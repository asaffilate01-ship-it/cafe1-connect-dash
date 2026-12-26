-- Private by default, including every existing staff-created code.
alter table public.promo_codes add column listed_on_menu boolean not null default false;

-- Only the existing promo managers can change listing, under promo_codes RLS.
-- A customer can discover the terms, but must still validate and claim at checkout.
create function public.cafe1_menu_offers()
returns table(code text, discount_type public.promo_discount_type, discount_value integer,
  min_subtotal_cents integer, applies_to text, first_order_only boolean, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.code, p.discount_type, p.discount_value, p.min_subtotal_cents,
         p.applies_to, p.first_order_only, p.expires_at
    from public.promo_codes p
    where p.listed_on_menu and p.active
      and (p.starts_at is null or p.starts_at <= now())
      and (p.expires_at is null or p.expires_at > now())
      and (p.max_uses is null or p.uses < p.max_uses)
      and p.min_subtotal_cents >= 0 and length(p.code) between 3 and 40
      and p.code = upper(trim(p.code))
      and not exists (select 1 from public.promo_codes x where x.id <> p.id and upper(x.code) = p.code)
      and ((p.discount_type = 'free_delivery' and p.applies_to in ('all','delivery'))
        or (p.discount_type = 'fixed_amount' and p.discount_value > 0)
        or (p.discount_type = 'percent' and p.discount_value between 1 and 100))
    order by p.expires_at nulls last, p.code limit 30;
$$;
revoke all on function public.cafe1_menu_offers() from public;
grant execute on function public.cafe1_menu_offers() to anon, authenticated, service_role;
