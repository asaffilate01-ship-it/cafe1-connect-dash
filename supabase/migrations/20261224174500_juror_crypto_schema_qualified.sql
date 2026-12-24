-- Juror PIN functions: call the encryption helpers by their real schema (extensions).
-- Bodies are otherwise unchanged; CREATE OR REPLACE keeps the existing grants.

CREATE OR REPLACE FUNCTION public.juror_opt_in_with_id(_code text, _source text DEFAULT 'online'::text)
 RETURNS TABLE(ok boolean, message text, pin text, already boolean, valid_until date)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  h public.voucher_holders%ROWTYPE;
  pbytes bytea;
  generated_pin text;
  court_date date := public.cafe1_court_today();
BEGIN
  IF _code IS NULL OR trim(_code) !~ '^[A-Za-z0-9-]{3,40}$' THEN
    RETURN QUERY SELECT false,'Enter your Juror ID exactly as issued by the court.',NULL::text,false,NULL::date;
    RETURN;
  END IF;
  SELECT * INTO h FROM public.voucher_holders v
    WHERE upper(v.code) = upper(trim(_code)) FOR UPDATE;
  IF NOT FOUND OR NOT h.active OR h.valid_from > court_date OR
    (h.valid_until IS NOT NULL AND h.valid_until < court_date) THEN
    RETURN QUERY SELECT false,'That Juror ID is not currently available. Ask the Café 1 team.',NULL::text,false,NULL::date;
    RETURN;
  END IF;
  IF h.pin_hash IS NOT NULL THEN
    RETURN QUERY SELECT true,
       'Security PIN already set. Enter your PIN when redeeming; browsing does not opt you in.',
       NULL::text,true,h.valid_until;
    RETURN;
  END IF;
  pbytes := extensions.gen_random_bytes(4);
  generated_pin := lpad((
      (get_byte(pbytes,0)::bigint * 16777216
      + get_byte(pbytes,1)::bigint * 65536
      + get_byte(pbytes,2)::bigint * 256
      + get_byte(pbytes,3)::bigint) % 1000000
    )::text,6,'0');
  UPDATE public.voucher_holders
    SET pin_hash = extensions.crypt(generated_pin, extensions.gen_salt('bf',11)),
        failed_pin_attempts=0,pin_locked_until=NULL,
        -- Never mark a juror opted in for a whole service by setting up a PIN.
        opted_in_at=NULL,opt_in_source=NULL,security_version=4,updated_at=now()
    WHERE id=h.id;
  INSERT INTO public.voucher_events(holder_id,code,event,detail)
    VALUES (h.id,h.code,'pin_issued','Private PIN issued for voucher spending; no daily claim made');
  RETURN QUERY SELECT true,
    'PIN set. You choose on each day by using the voucher. No use means no claim.',
    generated_pin,false,h.valid_until;
END $function$;

CREATE OR REPLACE FUNCTION public.verify_juror_voucher_credentials(_code text, _pin text)
 RETURNS TABLE(holder_id uuid, holder_name text, code text, allocated_cents integer, used_cents integer, remaining_cents integer, valid_from date, valid_until date, opted_in boolean, jury_room text, attendance_required boolean, attendance_verified boolean, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  h public.voucher_holders%ROWTYPE;
  alloc integer := 0;
  used integer := 0;
  st text := 'ok';
  present_today boolean := false;
  failures integer;
BEGIN
  IF _code IS NULL OR trim(_code) = '' OR _pin IS NULL OR _pin !~ '^[0-9]{6}$' THEN RETURN; END IF;

  SELECT * INTO h
  FROM public.voucher_holders v
  WHERE upper(v.code) = upper(trim(_code))
  FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  IF h.pin_locked_until IS NOT NULL AND h.pin_locked_until > now() THEN
    st := 'locked';
  ELSIF h.pin_hash IS NULL OR extensions.crypt(_pin, h.pin_hash) <> h.pin_hash THEN
    failures := h.failed_pin_attempts + 1;
    UPDATE public.voucher_holders
    SET failed_pin_attempts = failures,
        pin_locked_until = CASE WHEN failures >= 5 THEN now() + interval '15 minutes' ELSE NULL END,
        updated_at = now()
    WHERE id = h.id;
    IF failures = 5 THEN
      INSERT INTO public.voucher_events (holder_id, code, event, detail)
      VALUES (h.id, h.code, 'pin_locked', 'Five failed PIN attempts; locked for 15 minutes');
    END IF;
    RETURN;
  ELSE
    UPDATE public.voucher_holders
    SET failed_pin_attempts = 0,
        pin_locked_until = NULL,
        last_pin_verified_at = now(),
        updated_at = now()
    WHERE id = h.id;
  END IF;

  IF st = 'ok' THEN
    IF h.active IS NOT TRUE THEN st := 'inactive';
    ELSIF public.cafe1_court_today() < h.valid_from THEN st := 'not_started';
    ELSIF h.valid_until IS NOT NULL AND public.cafe1_court_today() > h.valid_until THEN st := 'expired';
    ELSIF NOT public.is_court_working_day(public.cafe1_court_today()) THEN st := 'non_sitting_day';
    END IF;
  END IF;

  IF st = 'ok' THEN
    SELECT a.amount_cents INTO alloc
    FROM public.voucher_allocations a
    WHERE a.holder_id = h.id AND a.for_date = public.cafe1_court_today();
    IF alloc IS NULL THEN alloc := h.daily_amount_cents; END IF;
  END IF;

  SELECT COALESCE(SUM(r.amount_cents), 0)::integer INTO used
  FROM public.voucher_redemptions r
  WHERE r.holder_id = h.id AND r.for_date = public.cafe1_court_today();

  SELECT EXISTS (
    SELECT 1 FROM public.juror_daily_presence p
    WHERE p.holder_id = h.id AND p.for_date = public.cafe1_court_today()
  ) INTO present_today;

  RETURN QUERY SELECT
    h.id, h.name, h.code, COALESCE(alloc, 0), COALESCE(used, 0),
    GREATEST(COALESCE(alloc, 0) - COALESCE(used, 0), 0),
    h.valid_from, h.valid_until, public.cafe1_is_juror_daily_participant(h.id,public.cafe1_court_today()),
    h.jury_room, h.attendance_required, present_today, st;
END $function$;

CREATE OR REPLACE FUNCTION public.cafe1_reset_juror_pin(_holder_id uuid, _reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  actor uuid;
  holder public.voucher_holders%ROWTYPE;
  pin_bytes bytea;
  generated_pin text;
BEGIN
  actor := public.cafe1_assert_operator(true);
  IF length(trim(COALESCE(_reason, ''))) < 4 THEN RAISE EXCEPTION 'A reason is required'; END IF;
  SELECT * INTO holder FROM public.voucher_holders WHERE id = _holder_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Juror ID not found'; END IF;

  pin_bytes := extensions.gen_random_bytes(4);
  generated_pin := lpad(((
      get_byte(pin_bytes, 0)::bigint * 16777216
    + get_byte(pin_bytes, 1)::bigint * 65536
    + get_byte(pin_bytes, 2)::bigint * 256
    + get_byte(pin_bytes, 3)::bigint
  ) % 1000000)::text, 6, '0');

  UPDATE public.voucher_holders
  SET pin_hash = extensions.crypt(generated_pin, extensions.gen_salt('bf', 11)),
      failed_pin_attempts = 0,
      pin_locked_until = NULL,
      security_version = 3,
      updated_at = now()
  WHERE id = holder.id;

  INSERT INTO public.voucher_events (holder_id, code, event, detail, actor_id)
  VALUES (holder.id, holder.code, 'pin_reset', trim(_reason), actor);

  RETURN jsonb_build_object('code', holder.code, 'pin', generated_pin);
END $function$;

CREATE OR REPLACE FUNCTION public.cafe1_issue_juror_batch(_batch text, _count integer DEFAULT 100, _valid_from date DEFAULT CURRENT_DATE, _service_days integer DEFAULT 10)
 RETURNS TABLE(code text, pin text, valid_from date, valid_until date)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  actor uuid;
  generated_code text;
  generated_pin text;
  raw text;
  random_pin_bytes bytea;
  pin_number bigint;
  end_date date;
  holder_id uuid;
  i integer;
BEGIN
  actor := public.cafe1_assert_operator(true);
  IF _count < 1 OR _count > 200 THEN RAISE EXCEPTION 'Issue between 1 and 200 codes'; END IF;
  IF _service_days < 1 OR _service_days > 60 THEN RAISE EXCEPTION 'Service days must be 1 to 60'; END IF;
  IF length(trim(COALESCE(_batch, ''))) < 2 OR length(_batch) > 120 THEN
    RAISE EXCEPTION 'A batch label is required';
  END IF;
  IF _valid_from < CURRENT_DATE - 7 OR _valid_from > CURRENT_DATE + 120 THEN
    RAISE EXCEPTION 'Invalid service start date';
  END IF;

  end_date := public.cafe1_add_court_working_days(_valid_from, _service_days);

  FOR i IN 1.._count LOOP
    LOOP
      raw := upper(encode(extensions.gen_random_bytes(8), 'hex'));
      generated_code := 'CV-' || substr(raw, 1, 4) || '-' || substr(raw, 5, 4) || '-' || substr(raw, 9, 8);
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM public.voucher_holders h WHERE upper(h.code) = generated_code
      );
    END LOOP;

    random_pin_bytes := extensions.gen_random_bytes(4);
    pin_number := (
      get_byte(random_pin_bytes, 0)::bigint * 16777216
      + get_byte(random_pin_bytes, 1)::bigint * 65536
      + get_byte(random_pin_bytes, 2)::bigint * 256
      + get_byte(random_pin_bytes, 3)::bigint
    ) % 1000000;
    generated_pin := lpad(pin_number::text, 6, '0');

    INSERT INTO public.voucher_holders (
      code, batch, active, daily_amount_cents, valid_from, valid_until,
      pin_hash, failed_pin_attempts, issued_by, attendance_required, security_version
    ) VALUES (
      generated_code, trim(_batch), true, 571, _valid_from, end_date,
      extensions.crypt(generated_pin, extensions.gen_salt('bf', 11)), 0, actor, true, 2
    ) RETURNING id INTO holder_id;

    INSERT INTO public.voucher_events (holder_id, code, event, detail, actor_id)
    VALUES (
      holder_id, generated_code, 'issued',
      format('Batch %s; %s court working days; valid %s to %s',
        trim(_batch), _service_days, _valid_from, end_date), actor
    );

    code := generated_code;
    pin := generated_pin;
    valid_from := _valid_from;
    valid_until := end_date;
    RETURN NEXT;
  END LOOP;
END $function$;
