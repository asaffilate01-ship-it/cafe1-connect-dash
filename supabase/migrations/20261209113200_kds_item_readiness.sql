-- Review migration: server-authoritative line checks shared by all KDS screens.
-- Existing historical ready/completed orders are not backfilled or rewritten.
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS kds_checked_at timestamptz;

CREATE OR REPLACE FUNCTION public.cafe1_kds_placeholder(_name text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT coalesce(_name ~* 'order[[:space:]]*[—–-]?[[:space:]]*check device'
    OR btrim(_name) ~* '^(sumup pos sale|deliveroo item|just eat item|uber eats item)$', false)
$$;
REVOKE ALL ON FUNCTION public.cafe1_kds_placeholder(text) FROM PUBLIC, anon, authenticated;

-- Lock parent before preparation-relevant writes. If a ticket is already
-- ready, reopen it deliberately before amending kitchen instructions.
CREATE OR REPLACE FUNCTION public.cafe1_guard_kds_line()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE _order_id uuid; _status text; _changed boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.order_id IS DISTINCT FROM OLD.order_id THEN
      RAISE EXCEPTION 'Cannot move a kitchen line to another order';
    END IF;
    _changed := ROW(NEW.name, NEW.qty, NEW.notes, NEW.menu_item_id, NEW.category_label)
      IS DISTINCT FROM ROW(OLD.name, OLD.qty, OLD.notes, OLD.menu_item_id, OLD.category_label);
    IF NOT _changed AND NEW.kds_checked_at IS NOT DISTINCT FROM OLD.kds_checked_at THEN
      RETURN NEW;
    END IF;
  ELSE
    _changed := true;
  END IF;
  IF TG_OP = 'DELETE' THEN _order_id := OLD.order_id;
  ELSE _order_id := NEW.order_id; END IF;
  SELECT status::text INTO _status FROM public.orders WHERE id = _order_id FOR UPDATE;
  IF _status = 'ready' AND _changed THEN
    RAISE EXCEPTION 'Reopen this ready ticket before changing kitchen items';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF TG_OP = 'INSERT' OR _changed THEN
    NEW.kds_checked_at := NULL;
    RETURN NEW;
  END IF;
  IF _status IS DISTINCT FROM 'preparing'
    OR auth.uid() IS NULL
    OR NOT (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'staff')) THEN
    RAISE EXCEPTION 'Kitchen or manager access required for preparation checks' USING ERRCODE = '42501';
  END IF;
  IF public.cafe1_kds_placeholder(NEW.name) THEN
    RAISE EXCEPTION 'Resolve the incomplete provider ticket before checking this item';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.cafe1_guard_kds_line() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS cafe1_kds_line_guard ON public.order_items;
CREATE TRIGGER cafe1_kds_line_guard BEFORE INSERT OR UPDATE OR DELETE ON public.order_items
FOR EACH ROW EXECUTE FUNCTION public.cafe1_guard_kds_line();

CREATE OR REPLACE FUNCTION public.cafe1_set_kds_item_checked(
  _order_id uuid, _item_id uuid, _checked boolean, _name text, _qty integer,
  _notes text, _menu_item_id uuid, _category_label text
) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE _status text; _result timestamptz; _count integer;
BEGIN
  IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'staff')) THEN
    RAISE EXCEPTION 'Kitchen or manager access required' USING ERRCODE = '42501';
  END IF;
  IF _checked IS NULL THEN RAISE EXCEPTION 'Check value required'; END IF;
  SELECT status::text INTO _status FROM public.orders WHERE id = _order_id FOR UPDATE;
  IF _status IS DISTINCT FROM 'preparing' THEN RAISE EXCEPTION 'Ticket is no longer preparing'; END IF;
  UPDATE public.order_items SET kds_checked_at = CASE WHEN _checked THEN coalesce(kds_checked_at, now()) ELSE NULL END
  WHERE id = _item_id AND order_id = _order_id
    AND name = _name AND qty = _qty AND notes IS NOT DISTINCT FROM _notes
    AND menu_item_id IS NOT DISTINCT FROM _menu_item_id AND category_label IS NOT DISTINCT FROM _category_label
    AND NOT public.cafe1_kds_placeholder(name)
  RETURNING kds_checked_at INTO _result;
  GET DIAGNOSTICS _count = ROW_COUNT;
  IF _count <> 1 THEN RAISE EXCEPTION 'Item changed or is incomplete; refresh the kitchen board'; END IF;
  RETURN _result;
END;
$$;
REVOKE ALL ON FUNCTION public.cafe1_set_kds_item_checked(uuid,uuid,boolean,text,integer,text,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cafe1_set_kds_item_checked(uuid,uuid,boolean,text,integer,text,uuid,text) TO authenticated;

-- Gate any actual transition into ready, including bulk or direct API updates.
-- Parent-row locking serializes staff checks, edits and ready transition.
CREATE OR REPLACE FUNCTION public.cafe1_guard_kds_ready()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NEW.status::text = 'ready' AND OLD.status IS DISTINCT FROM NEW.status THEN
    IF NOT EXISTS (SELECT 1 FROM public.order_items WHERE order_id = NEW.id)
      OR EXISTS (SELECT 1 FROM public.order_items WHERE order_id = NEW.id
        AND (kds_checked_at IS NULL OR public.cafe1_kds_placeholder(name))) THEN
      RAISE EXCEPTION 'Check every kitchen item before marking this order ready';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.cafe1_guard_kds_ready() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS cafe1_kds_ready_guard ON public.orders;
CREATE TRIGGER cafe1_kds_ready_guard BEFORE UPDATE OF status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.cafe1_guard_kds_ready();
