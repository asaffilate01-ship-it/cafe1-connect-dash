-- Review-branch implementation of PR #64. Additive only; no historical order
-- repricing, voucher redemption, claim submission or provider activation.
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS pricing_snapshot jsonb;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS pricing_voucher_reservation_token uuid;
-- The token is a server-created hold reference, never the juror code or PIN.
CREATE UNIQUE INDEX IF NOT EXISTS orders_pricing_voucher_token_uidx ON public.orders(pricing_voucher_reservation_token)
  WHERE pricing_voucher_reservation_token IS NOT NULL;
CREATE OR REPLACE FUNCTION public.cafe1_attach_priced_web_voucher()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.pricing_snapshot->>'version' = 'court-pricing-v1' AND NEW.source <> 'counter' AND NEW.voucher_cents > 0 THEN
    IF NEW.pricing_voucher_reservation_token IS NULL OR NOT public.attach_juror_voucher_reservation(NEW.pricing_voucher_reservation_token, NEW.id) THEN
      RAISE EXCEPTION 'Voucher reservation could not be attached';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.voucher_redemptions
      WHERE order_id = NEW.id AND holder_id = NEW.voucher_holder_id AND amount_cents = NEW.voucher_cents) THEN
      RAISE EXCEPTION 'Voucher funding does not match the priced order';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.cafe1_attach_priced_web_voucher() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cafe1_attach_priced_web_voucher AFTER INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.cafe1_attach_priced_web_voucher();

-- New website orders debit their chosen benefit in the same transaction as
-- the order insert. An INSERT conflict or insufficient balance rolls back
-- the debit. Legacy orders retain their existing accounting semantics.
CREATE OR REPLACE FUNCTION public.cafe1_apply_priced_order_benefit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  p public.promo_codes%ROWTYPE;
  email text;
  matched record;
BEGIN
  IF NEW.pricing_snapshot->>'version' IS DISTINCT FROM 'court-pricing-v1'
     OR NEW.source = 'counter' THEN RETURN NEW; END IF;
  IF NEW.points_redeemed > 0 OR NEW.loyalty_free_drinks_used > 0 OR NEW.promo_code IS NOT NULL THEN
    IF NEW.account_id IS NOT NULL OR NEW.voucher_holder_id IS NOT NULL THEN
      RAISE EXCEPTION 'Court vouchers and tabs cannot combine retail benefits';
    END IF;
    IF (NEW.points_redeemed > 0)::int + (NEW.loyalty_free_drinks_used > 0)::int + (NEW.promo_code IS NOT NULL)::int > 1 THEN
      RAISE EXCEPTION 'Choose one retail benefit';
    END IF;
  END IF;
  IF NEW.customer_id IS NOT NULL THEN
    PERFORM 1 FROM public.profiles WHERE id = NEW.customer_id FOR UPDATE;
    SELECT lower(trim(u.email)) INTO email FROM auth.users u
      WHERE u.id = NEW.customer_id AND u.email_confirmed_at IS NOT NULL FOR UPDATE;
  END IF;
  IF NEW.points_redeemed > 0 OR NEW.loyalty_free_drinks_used > 0 THEN
    IF email IS NULL THEN RAISE EXCEPTION 'Verified loyalty account required'; END IF;
    UPDATE public.profiles SET
      loyalty_points = loyalty_points - NEW.points_redeemed,
      free_drinks_available = free_drinks_available - NEW.loyalty_free_drinks_used,
      free_drinks_redeemed = free_drinks_redeemed + NEW.loyalty_free_drinks_used
    WHERE id = NEW.customer_id AND loyalty_points >= NEW.points_redeemed
      AND free_drinks_available >= NEW.loyalty_free_drinks_used;
    IF NOT FOUND THEN RAISE EXCEPTION 'Reward balance changed; review your basket'; END IF;
  END IF;
  IF NEW.promo_code IS NOT NULL THEN
    SELECT * INTO p FROM public.promo_codes WHERE upper(code) = upper(NEW.promo_code) FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Promotion no longer available'; END IF;
    SELECT * INTO matched FROM public.validate_promo_code(NEW.promo_code, NEW.subtotal_cents, NEW.type::text, email);
    IF NOT FOUND OR matched.valid IS NOT TRUE THEN RAISE EXCEPTION 'Promotion no longer available'; END IF;
    IF p.discount_type::text IS DISTINCT FROM NEW.pricing_snapshot->'promoTerms'->>'type'
       OR p.discount_value IS DISTINCT FROM (NEW.pricing_snapshot->'promoTerms'->>'value')::integer THEN
      RAISE EXCEPTION 'Promotion changed; review your basket';
    END IF;
    IF p.first_order_only AND (
      email IS NULL OR EXISTS (
        SELECT 1 FROM public.orders o WHERE o.customer_id = NEW.customer_id
        AND o.status NOT IN ('cancelled','refunded')
        AND o.payment_status <> 'failed'
      )
    ) THEN RAISE EXCEPTION 'First-order promotion is not available'; END IF;
    IF NOT public.consume_promo_use(NEW.promo_code) THEN RAISE EXCEPTION 'Promotion usage limit reached'; END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.cafe1_apply_priced_order_benefit() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cafe1_priced_order_benefit BEFORE INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.cafe1_apply_priced_order_benefit();

-- Release only on an authoritative pending -> failed transition; the existing
-- provider reconciler must first establish that the payment was not made.
CREATE OR REPLACE FUNCTION public.cafe1_release_priced_order_benefit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.pricing_snapshot->>'version' IS DISTINCT FROM 'court-pricing-v1'
     OR OLD.source = 'counter' OR OLD.payment_status <> 'pending'
     OR NEW.payment_status <> 'failed' THEN RETURN NEW; END IF;
  IF OLD.customer_id IS NOT NULL AND (OLD.points_redeemed > 0 OR OLD.loyalty_free_drinks_used > 0) THEN
    UPDATE public.profiles SET
      loyalty_points = loyalty_points + OLD.points_redeemed,
      free_drinks_available = free_drinks_available + OLD.loyalty_free_drinks_used,
      free_drinks_redeemed = greatest(0, free_drinks_redeemed - OLD.loyalty_free_drinks_used)
    WHERE id = OLD.customer_id;
  END IF;
  IF OLD.voucher_holder_id IS NOT NULL AND OLD.voucher_cents > 0 THEN
    WITH released AS (DELETE FROM public.voucher_redemptions
      WHERE order_id = OLD.id RETURNING holder_id, amount_cents)
    INSERT INTO public.voucher_events(holder_id,code,event,amount_cents,order_id,detail)
      SELECT r.holder_id,h.code,'release',r.amount_cents,OLD.id,'Payment abandoned after provider reconciliation'
      FROM released r JOIN public.voucher_holders h ON h.id=r.holder_id;
  END IF;
  IF OLD.promo_code IS NOT NULL THEN
    UPDATE public.promo_codes SET uses = greatest(0, uses - 1)
    WHERE upper(code) = upper(OLD.promo_code);
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.cafe1_release_priced_order_benefit() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cafe1_priced_order_benefit_release AFTER UPDATE OF payment_status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.cafe1_release_priced_order_benefit();

-- Serialize web and till tab charges on the same account row. The existing
-- till RPC already obtains this lock; the trigger also covers direct website
-- INSERT. An already-linked order is not recharged or repriced.
CREATE OR REPLACE FUNCTION public.cafe1_guard_new_tab_charge()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  acct public.accounts%ROWTYPE;
  charges bigint;
  credits bigint;
BEGIN
  IF NEW.payment_status <> 'on_account' OR NEW.account_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.payment_status = 'on_account' AND OLD.account_id = NEW.account_id THEN RETURN NEW; END IF;
  END IF;
  IF NEW.voucher_holder_id IS NOT NULL OR NEW.voucher_cents > 0 OR NEW.juror_discount_cents > 0
     OR NEW.discount_cents > 0 OR NEW.points_redeemed > 0 OR NEW.promo_code IS NOT NULL THEN
    RAISE EXCEPTION 'A voucher or discounted retail order cannot be moved to a tab';
  END IF;
  SELECT * INTO acct FROM public.accounts WHERE id = NEW.account_id AND active = true FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'That tab account is not available'; END IF;
  SELECT coalesce(sum(greatest(total_cents - refunded_cents, 0)), 0) INTO charges
  FROM public.orders WHERE account_id = NEW.account_id AND payment_status = 'on_account' AND id <> NEW.id;
  SELECT coalesce(sum(amount_cents), 0) INTO credits FROM public.account_payments
  WHERE account_id = NEW.account_id AND settled_at IS NULL;
  IF acct.credit_limit_cents IS NOT NULL AND greatest(charges - credits, 0) + greatest(NEW.total_cents - NEW.refunded_cents, 0) > acct.credit_limit_cents THEN
    RAISE EXCEPTION 'This tab would exceed its credit limit';
  END IF;
  -- The till prepares a normal-price pending order before moving it onto a tab.
  IF TG_OP = 'UPDATE' AND NEW.source = 'counter' AND OLD.pricing_snapshot->>'version' = 'court-pricing-v1' THEN
    NEW.pricing_snapshot := OLD.pricing_snapshot || jsonb_build_object('scheme','tab','customerDueCents',0,'tabChargeCents',NEW.total_cents,
      'lines', (SELECT coalesce(jsonb_agg(line || jsonb_build_object('tabCents',line->'personalCents','personalCents',0)), '[]'::jsonb)
        FROM jsonb_array_elements(coalesce(OLD.pricing_snapshot->'lines','[]'::jsonb)) line));
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.cafe1_guard_new_tab_charge() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cafe1_guard_new_tab_charge BEFORE INSERT OR UPDATE OF payment_status, account_id ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.cafe1_guard_new_tab_charge();

-- A snapshot is immutable after initial pricing except the explicit pending
-- till -> tab transition, which relabels its funding without changing price.
CREATE OR REPLACE FUNCTION public.cafe1_lock_pricing_snapshot()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.pricing_snapshot IS NOT NULL AND NEW.pricing_snapshot IS DISTINCT FROM OLD.pricing_snapshot
    AND NOT (OLD.source = 'counter' AND OLD.payment_status = 'pending'
      AND NEW.payment_status = 'on_account' AND NEW.account_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Original pricing snapshot cannot be changed';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.cafe1_lock_pricing_snapshot() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cafe1_lock_pricing_snapshot BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.cafe1_lock_pricing_snapshot();

-- Largest-remainder allocations in integer pence, partitioned by food/drink
-- for the voucher. Stable unit ID is the tie-breaker. This mirrors the TS
-- engine for the currently supported till benefits.
CREATE OR REPLACE FUNCTION public.cafe1_counter_unit_allocations(_units jsonb, _voucher integer, _juror integer, _manual integer)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  WITH units AS (
    SELECT u->>'id' AS id, u->>'kind' AS kind, (u->>'gross')::bigint AS gross,
      coalesce((u->>'deal')::boolean,false) AS deal
    FROM jsonb_array_elements(_units) u
  ), totals AS (
    SELECT coalesce(sum(gross) FILTER (WHERE kind='food'),0) AS food,
      coalesce(sum(gross) FILTER (WHERE kind<>'food'),0) AS drink
    FROM units
  ), voucher_ratio AS (
    SELECT units.*, CASE WHEN kind='food' THEN least(_voucher,food) ELSE greatest(_voucher-food,0) END AS amount,
      CASE WHEN kind='food' THEN food ELSE drink END AS denom
    FROM units CROSS JOIN totals
  ), voucher_floor AS (
    SELECT *, coalesce(floor(gross*amount/nullif(denom,0)),0)::bigint AS q,
      coalesce(mod(gross*amount,nullif(denom,0)),0) AS rem FROM voucher_ratio
  ), voucher_rank AS (
    SELECT *, row_number() OVER (PARTITION BY kind ORDER BY rem DESC,id COLLATE "C") AS rn,
      sum(q) OVER (PARTITION BY kind) AS floor_sum FROM voucher_floor
  ), voucher_alloc AS (
    SELECT *, q + CASE WHEN rn <= amount-floor_sum THEN 1 ELSE 0 END AS voucher FROM voucher_rank
  ), discount_weights AS (
    SELECT *, CASE WHEN _juror>0 AND kind='food' THEN gross-voucher
      WHEN _manual>0 AND NOT deal THEN gross ELSE 0 END AS weight,
      _juror+_manual AS to_allocate FROM voucher_alloc
  ), discount_ratio AS (
    SELECT *, sum(weight) OVER () AS base FROM discount_weights
  ), discount_floor AS (
    SELECT *, coalesce(floor(weight*to_allocate/nullif(base,0)),0)::bigint AS d,
      coalesce(mod(weight*to_allocate,nullif(base,0)),0) AS dr FROM discount_ratio
  ), discount_rank AS (
    SELECT *, row_number() OVER (ORDER BY dr DESC,id COLLATE "C") AS drn,
      sum(d) OVER () AS dfloor FROM discount_floor
  ), final AS (
    SELECT *, d + CASE WHEN drn <= to_allocate-dfloor THEN 1 ELSE 0 END AS reduction FROM discount_rank
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'grossCents',gross,
    'voucherCents',voucher,'jurorDiscountCents',CASE WHEN _juror>0 THEN reduction ELSE 0 END,
    'retailDiscountCents',CASE WHEN _manual>0 THEN reduction ELSE 0 END,
    'personalCents',gross-voucher-reduction,'tabCents',0) ORDER BY id COLLATE "C"),'[]'::jsonb)
  FROM final
$$;
REVOKE ALL ON FUNCTION public.cafe1_counter_unit_allocations(jsonb,integer,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cafe1_counter_unit_allocations(jsonb,integer,integer,integer) TO service_role;

-- Pure SQL counterpart of the food-first allocation; no beverages, delivery
-- or tips can receive the food-only excess discount.
CREATE OR REPLACE FUNCTION public.cafe1_food_first_discount(_food integer, _voucher integer)
RETURNS integer LANGUAGE sql IMMUTABLE STRICT SET search_path = public AS $$
  SELECT round(greatest(_food - greatest(_voucher, 0), 0) * 0.10)::integer
$$;
REVOKE ALL ON FUNCTION public.cafe1_food_first_discount(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cafe1_food_first_discount(integer, integer) TO service_role;

-- Match the existing catalogue's declared value deal definition; protect the
-- whole selected deal, including paid upgrades, pending owner policy approval.
CREATE OR REPLACE FUNCTION public.cafe1_is_value_deal(_menu_id uuid, _category_id uuid, _price integer, _beverage boolean)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  WITH options AS (
    SELECT trim(regexp_replace(lower(name),'[^a-z0-9]+',' ','g')) AS name,
      trim(regexp_replace(lower(coalesce(group_name,'')),'[^a-z0-9]+',' ','g')) AS grp,
      group_type, required, max_selections, min_selections, price_cents
    FROM public.menu_modifiers WHERE active = true
      AND (item_id = _menu_id OR (item_id IS NULL AND category_id = _category_id))
  ), portions AS (
    SELECT count(*) = 2 AND count(*) FILTER (WHERE group_type = 'single' AND required AND max_selections = 1) = 2
      AND count(*) FILTER (WHERE name = 'small' AND price_cents = 0) = 1
      AND count(*) FILTER (WHERE name = 'regular' AND price_cents >= 0) = 1 AS valid
    FROM options WHERE grp = 'portion'
  )
  SELECT NOT _beverage AND _price BETWEEN 1 AND 600 AND
    (SELECT count(*) = 2
      AND count(*) FILTER (WHERE group_type = 'single' AND required AND max_selections = 1 AND price_cents = 0) = 2
      AND count(*) FILTER (WHERE name = 'water') = 1
      AND count(*) FILTER (WHERE name = 'squash') = 1
      FROM options WHERE grp = 'included drink')
    AND NOT EXISTS (SELECT 1 FROM options WHERE grp <> 'included drink'
      AND (required OR coalesce(min_selections,0) > 0)
      AND NOT (price_cents = 0 OR (grp = 'portion' AND (SELECT valid FROM portions))))
$$;
REVOKE ALL ON FUNCTION public.cafe1_is_value_deal(uuid, uuid, integer, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cafe1_is_value_deal(uuid, uuid, integer, boolean) TO service_role;

-- Preserve the secure legacy RPC signature; new clients include an expected
-- total to abort a stale quote before a payment or cash record is committed.
CREATE FUNCTION public.prepare_counter_order_priced(
  _idempotency_key uuid,
  _shift_id uuid,
  _customer_name text,
  _order_type text,
  _table_number text,
  _terminal text,
  _voucher_code text,
  _voucher_pin text,
  _payment_mode text,
  _manual_card_reference text,
  _items jsonb,
  _manual_discount_type text DEFAULT NULL,
  _manual_discount_value integer DEFAULT 0,
  _manual_discount_reason text DEFAULT NULL,
  _expected_total_cents integer DEFAULT NULL
)
RETURNS TABLE(
  order_id uuid,
  order_number integer,
  total_cents integer,
  subtotal_cents integer,
  voucher_cents integer,
  voucher_code text,
  juror_discount_cents integer,
  payment_status public.payment_status
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE
  existing public.orders%ROWTYPE;
  shift_row public.till_shifts%ROWTYPE;
  created public.orders%ROWTYPE;
  item jsonb;
  menu public.menu_items%ROWTYPE;
  modifier_total integer;
  modifier_count integer;
  requested_modifier_count integer;
  unit_cents integer;
  subtotal integer := 0;
  food_subtotal integer := 0;
  eligible_subtotal integer := 0;
  priced_units jsonb := '[]'::jsonb;
  basket_index integer := 0;
  is_deal boolean;
  reservation record;
  reservation_token uuid;
  redeemed integer := 0;
  juror_discount integer := 0;
  manual_discount integer := 0;
  payable integer := 0;
  holder_id uuid;
  canonical_voucher_code text;
  final_method text;
  settled boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT (
    public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'staff')
  ) THEN RAISE EXCEPTION 'Forbidden'; END IF;

  SELECT * INTO shift_row FROM public.till_shifts
  WHERE id = _shift_id AND terminal = _terminal AND closed_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT (
    public.has_role(auth.uid(), 'admin') OR shift_row.staff_id = auth.uid()
  ) THEN RAISE EXCEPTION 'An open shift for this terminal is required'; END IF;

  SELECT * INTO existing FROM public.orders WHERE idempotency_key = _idempotency_key;
  IF FOUND THEN
    IF existing.till_shift_id IS DISTINCT FROM _shift_id OR existing.pos_terminal IS DISTINCT FROM _terminal
      OR (_expected_total_cents IS NOT NULL AND existing.total_cents <> _expected_total_cents) THEN
      RAISE EXCEPTION 'Idempotency key belongs to a different shift';
    END IF;
    RETURN QUERY SELECT existing.id, existing.order_number, existing.total_cents,
      existing.subtotal_cents, existing.voucher_cents, canonical_voucher_code,
      existing.juror_discount_cents, existing.payment_status;
    RETURN;
  END IF;

  IF NULLIF(trim(_voucher_code), '') IS NOT NULL
    AND NULLIF(trim(_manual_discount_type), '') IS NOT NULL THEN
    RAISE EXCEPTION 'A court voucher cannot combine with a manual discount';
  END IF;

  IF _order_type NOT IN ('dine_in', 'collection') THEN
    RAISE EXCEPTION 'Counter delivery orders require a full delivery address';
  END IF;
  IF _terminal NOT IN ('jury', 'judge', 'public') THEN RAISE EXCEPTION 'Invalid terminal'; END IF;
  IF _payment_mode NOT IN ('reader', 'cash', 'manual') THEN RAISE EXCEPTION 'Invalid payment mode'; END IF;
  IF _payment_mode = 'manual' AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Manager approval required for a manual card payment';
  END IF;
  IF _payment_mode = 'manual' AND length(trim(COALESCE(_manual_card_reference, ''))) < 4 THEN
    RAISE EXCEPTION 'Card terminal receipt reference is required';
  END IF;
  IF NULLIF(trim(COALESCE(_manual_discount_type, '')), '') IS NOT NULL THEN
    IF _manual_discount_type NOT IN ('percent', 'fixed_amount') THEN
      RAISE EXCEPTION 'Invalid manual discount type';
    END IF;
    IF COALESCE(_manual_discount_value, 0) <= 0 THEN
      RAISE EXCEPTION 'Enter a manual discount amount';
    END IF;
    IF _manual_discount_type = 'percent' AND _manual_discount_value > 100 THEN
      RAISE EXCEPTION 'A manual discount cannot exceed 100 percent';
    END IF;
    IF length(trim(COALESCE(_manual_discount_reason, ''))) < 3 THEN
      RAISE EXCEPTION 'A reason is required for a manual discount';
    END IF;
  END IF;
  IF jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) < 1
    OR jsonb_array_length(_items) > 60 THEN
    RAISE EXCEPTION 'Order must contain 1 to 60 lines';
  END IF;

  FOR item IN SELECT value FROM jsonb_array_elements(_items)
  LOOP
    SELECT * INTO menu FROM public.menu_items
      WHERE id = (item->>'menu_item_id')::uuid AND active = true FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'An item is unavailable'; END IF;
    IF COALESCE((item->>'qty')::integer, 0) < 1 OR (item->>'qty')::integer > 50 THEN
      RAISE EXCEPTION 'Invalid item quantity';
    END IF;

    IF jsonb_typeof(COALESCE(item->'modifier_ids', '[]'::jsonb)) <> 'array'
      OR jsonb_array_length(COALESCE(item->'modifier_ids', '[]'::jsonb)) > 20 THEN
      RAISE EXCEPTION 'Invalid add-on selection';
    END IF;
    PERFORM 1 FROM public.menu_modifiers mm WHERE mm.active = true
      AND (mm.item_id = menu.id OR (mm.item_id IS NULL AND mm.category_id = menu.category_id))
      FOR SHARE;
    IF EXISTS (
      WITH options AS (
        SELECT coalesce(nullif(trim(mm.group_name),''),'Extras') AS grp,
          greatest(CASE WHEN mm.required THEN 1 ELSE 0 END, coalesce(mm.min_selections,0)) AS minimum,
          mm.max_selections AS maximum, mm.group_type, mm.is_exclusive,
          mm.id IN (SELECT jsonb_array_elements_text(COALESCE(item->'modifier_ids','[]'::jsonb))::uuid) AS chosen
        FROM public.menu_modifiers mm WHERE mm.active = true
          AND (mm.item_id = menu.id OR (mm.item_id IS NULL AND mm.category_id = menu.category_id))
      ), limits AS (
        SELECT grp, max(minimum) AS min_count,
          min(CASE WHEN maximum IS NULL AND group_type IS DISTINCT FROM 'single' THEN NULL
            ELSE greatest(minimum, coalesce(maximum,1)) END) AS max_count,
          count(*) FILTER (WHERE chosen) AS actual,
          bool_or(chosen AND coalesce(is_exclusive,false)) AS exclusive
        FROM options GROUP BY grp
      )
      SELECT 1 FROM limits WHERE actual < min_count OR actual > max_count OR (exclusive AND actual > 1)
    ) THEN RAISE EXCEPTION 'Required or exclusive add-on selection is invalid'; END IF;
    requested_modifier_count := COALESCE(jsonb_array_length(COALESCE(item->'modifier_ids', '[]'::jsonb)), 0);
    SELECT COALESCE(SUM(mm.price_cents), 0)::integer, COUNT(*)::integer
      INTO modifier_total, modifier_count
    FROM public.menu_modifiers mm
    WHERE mm.active = true
      AND mm.id IN (
        SELECT jsonb_array_elements_text(COALESCE(item->'modifier_ids', '[]'::jsonb))::uuid
      )
      AND (mm.item_id = menu.id OR (mm.item_id IS NULL AND mm.category_id = menu.category_id));
    IF modifier_count <> requested_modifier_count THEN
      RAISE EXCEPTION 'An add-on is unavailable for this item';
    END IF;

    unit_cents := menu.price_cents + modifier_total;
    subtotal := subtotal + unit_cents * (item->>'qty')::integer;
    is_deal := public.cafe1_is_value_deal(menu.id, menu.category_id, menu.price_cents, menu.is_beverage);
    priced_units := priced_units || (
      SELECT jsonb_agg(jsonb_build_object('id',menu.id::text||':'||basket_index||':'||n,
        'kind',CASE WHEN menu.is_beverage THEN 'beverage' ELSE 'food' END, 'gross',unit_cents, 'deal',is_deal))
      FROM generate_series(0,(item->>'qty')::integer-1) n
    );
    basket_index := basket_index + 1;
    IF NOT is_deal THEN
      eligible_subtotal := eligible_subtotal + unit_cents * (item->>'qty')::integer;
    END IF;
    IF NOT menu.is_beverage THEN
      food_subtotal := food_subtotal + unit_cents * (item->>'qty')::integer;
    END IF;
  END LOOP;

  IF subtotal < 0 OR subtotal > 1000000 THEN RAISE EXCEPTION 'Invalid basket value'; END IF;
  INSERT INTO public.orders (
    idempotency_key, till_shift_id, customer_name, customer_phone, type, table_number,
    subtotal_cents, delivery_fee_cents, discount_cents, juror_discount_cents,
    voucher_cents, total_cents, status, payment_status, payment_method,
    pos_terminal, source, schedule_mode
  ) VALUES (
    _idempotency_key, _shift_id, COALESCE(NULLIF(trim(_customer_name), ''), 'Counter'), '',
    _order_type::public.order_type,
    CASE WHEN _order_type = 'dine_in' THEN NULLIF(trim(_table_number), '') ELSE NULL END,
    subtotal, 0, 0, 0, 0, subtotal, 'pending_payment', 'pending',
    CASE WHEN _payment_mode = 'cash' THEN 'cash' ELSE 'card' END,
    _terminal, 'counter', 'asap'
  ) RETURNING * INTO created;

  IF NULLIF(trim(_voucher_code), '') IS NOT NULL THEN
    reservation_token := gen_random_uuid();
    SELECT * INTO reservation FROM public.reserve_juror_voucher(
      _voucher_code, _voucher_pin, subtotal, reservation_token, 'counter'
    );
    IF NOT FOUND THEN RAISE EXCEPTION 'Voucher could not be reserved'; END IF;
    holder_id := reservation.holder_id;
    canonical_voucher_code := reservation.voucher_code;
    redeemed := reservation.reserved_cents;
    IF redeemed > 0 AND NOT public.attach_juror_voucher_reservation(reservation_token, created.id) THEN
      RAISE EXCEPTION 'Voucher reservation could not be attached';
    END IF;
  END IF;

  payable := GREATEST(subtotal - redeemed, 0);
  IF holder_id IS NOT NULL THEN
    juror_discount := public.cafe1_food_first_discount(food_subtotal, redeemed);
    payable := GREATEST(payable - juror_discount, 0);
  END IF;

  IF NULLIF(trim(COALESCE(_manual_discount_type, '')), '') IS NOT NULL AND payable > 0 THEN
    manual_discount := CASE
      WHEN _manual_discount_type = 'percent'
        THEN ROUND(eligible_subtotal * (_manual_discount_value::numeric / 100))::integer
      ELSE _manual_discount_value
    END;
    manual_discount := LEAST(GREATEST(manual_discount, 0), eligible_subtotal, payable);
    payable := payable - manual_discount;
  END IF;

  IF _expected_total_cents IS NOT NULL AND payable <> _expected_total_cents THEN
    RAISE EXCEPTION 'Basket price or allowance changed; review your total';
  END IF;
  settled := _payment_mode IN ('cash', 'manual') OR payable = 0;
  final_method := CASE
    WHEN payable = 0 AND redeemed > 0 THEN 'voucher'
    WHEN _payment_mode = 'cash' THEN 'cash'
    ELSE 'card'
  END;

  UPDATE public.orders SET
    voucher_cents = redeemed,
    voucher_holder_id = holder_id,
    juror_discount_cents = juror_discount,
    discount_cents = manual_discount,
    total_cents = payable,
    pricing_snapshot = jsonb_build_object('version','court-pricing-v1','scheme',
      CASE WHEN holder_id IS NOT NULL THEN 'juror' ELSE 'public' END,
      'subtotalCents',subtotal,'foodSubtotalCents',food_subtotal,
      'eligibleSubtotalCents',eligible_subtotal,'voucherCents',redeemed,
      'jurorDiscountCents',juror_discount,'retailDiscountCents',manual_discount,
      'customerDueCents',payable,'tabChargeCents',0,
      'lines',public.cafe1_counter_unit_allocations(priced_units,redeemed,juror_discount,manual_discount)),
    payment_method = final_method,
    payment_status = CASE WHEN settled THEN 'paid'::public.payment_status ELSE 'pending'::public.payment_status END,
    status = CASE WHEN settled THEN 'preparing'::public.order_status ELSE 'pending_payment'::public.order_status END,
    sumup_transaction_id = CASE WHEN _payment_mode = 'manual' THEN trim(_manual_card_reference) ELSE NULL END
  WHERE id = created.id
  RETURNING * INTO created;

  FOR item IN SELECT value FROM jsonb_array_elements(_items)
  LOOP
    SELECT * INTO menu FROM public.menu_items WHERE id = (item->>'menu_item_id')::uuid;
    SELECT COALESCE(SUM(mm.price_cents), 0)::integer INTO modifier_total
    FROM public.menu_modifiers mm
    WHERE mm.id IN (
      SELECT jsonb_array_elements_text(COALESCE(item->'modifier_ids', '[]'::jsonb))::uuid
    );
    INSERT INTO public.order_items (
      order_id, menu_item_id, name, qty, unit_price_cents, notes
    ) VALUES (
      created.id, menu.id, menu.name, (item->>'qty')::integer,
      menu.price_cents + modifier_total,
      NULLIF(concat_ws(
        ' · ',
        NULLIF((
          SELECT string_agg(mm.name, ' · ' ORDER BY mm.name)
          FROM public.menu_modifiers mm
          WHERE mm.id IN (
            SELECT jsonb_array_elements_text(COALESCE(item->'modifier_ids', '[]'::jsonb))::uuid
          )
        ), ''),
        NULLIF(left(trim(COALESCE(item->>'notes', '')), 200), '')
      ), '')
    );
  END LOOP;

  IF redeemed > 0 THEN
    INSERT INTO public.order_payments (
      order_id, method, amount_cents, received_by
    ) VALUES (created.id, 'voucher', redeemed, auth.uid());
  END IF;
  IF settled AND payable > 0 THEN
    INSERT INTO public.order_payments (
      order_id, method, amount_cents, provider, provider_transaction_id, received_by
    ) VALUES (
      created.id, CASE WHEN _payment_mode = 'cash' THEN 'cash' ELSE 'card' END,
      payable, CASE WHEN _payment_mode = 'manual' THEN 'external_terminal' ELSE NULL END,
      CASE WHEN _payment_mode = 'manual' THEN trim(_manual_card_reference) ELSE NULL END,
      auth.uid()
    );
  END IF;
  IF _payment_mode = 'cash' AND payable > 0 THEN
    INSERT INTO public.till_cash_events (
      shift_id, actor_id, order_id, event_type, amount_cents, reason
    ) VALUES (_shift_id, auth.uid(), created.id, 'sale', payable, 'Counter cash sale');
  END IF;

  INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, terminal, detail)
  VALUES (
    auth.uid(), CASE WHEN settled THEN 'order.counter.settled' ELSE 'order.counter.prepared' END,
    'order', created.id, _terminal,
    jsonb_build_object(
      'order_number', created.order_number,
      'subtotal_cents', subtotal,
      'voucher_cents', redeemed,
      'juror_discount_cents', juror_discount,
      'manual_discount_cents', manual_discount,
      'manual_discount_type', _manual_discount_type,
      'manual_discount_reason', NULLIF(trim(COALESCE(_manual_discount_reason, '')), ''),
      'total_cents', payable,
      'payment_mode', _payment_mode,
      'shift_id', _shift_id
    )
  );

  RETURN QUERY SELECT created.id, created.order_number, created.total_cents,
    created.subtotal_cents, created.voucher_cents, canonical_voucher_code,
    created.juror_discount_cents, created.payment_status;
END $fn$;


REVOKE ALL ON FUNCTION public.prepare_counter_order_priced(uuid, uuid, text, text, text, text, text, text, text, text, jsonb, text, integer, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prepare_counter_order_priced(uuid, uuid, text, text, text, text, text, text, text, text, jsonb, text, integer, text, integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.prepare_counter_order_secure(
  _idempotency_key uuid,
  _shift_id uuid,
  _customer_name text,
  _order_type text,
  _table_number text,
  _terminal text,
  _voucher_code text,
  _voucher_pin text,
  _payment_mode text,
  _manual_card_reference text,
  _items jsonb,
  _manual_discount_type text DEFAULT NULL,
  _manual_discount_value integer DEFAULT 0,
  _manual_discount_reason text DEFAULT NULL
)
RETURNS TABLE(
  order_id uuid,
  order_number integer,
  total_cents integer,
  subtotal_cents integer,
  voucher_cents integer,
  voucher_code text,
  juror_discount_cents integer,
  payment_status public.payment_status
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
BEGIN
  RETURN QUERY SELECT * FROM public.prepare_counter_order_priced(
    _idempotency_key, _shift_id, _customer_name, _order_type, _table_number,
    _terminal, _voucher_code, _voucher_pin, _payment_mode, _manual_card_reference,
    _items, _manual_discount_type, _manual_discount_value, _manual_discount_reason, NULL
  );
END $fn$;
