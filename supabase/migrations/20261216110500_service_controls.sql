-- Account lock also serialises older callers using cafe1_record_tab_payment.
create function cafe1_inbound.prevent_repeat_payment() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if nullif(trim(new.reference),'') is null then return new; end if;
 perform 1 from public.accounts where id=new.account_id for update;
 if exists(select from public.account_payments where account_id=new.account_id and method=new.method and lower(trim(reference))=lower(trim(new.reference))) then
 raise exception 'Payment reference already recorded on this tab. Refresh the statement.';
 end if;
 return new;
end $$;
create trigger cafe1_no_repeat_payment before insert on public.account_payments
 for each row execute function cafe1_inbound.prevent_repeat_payment();

-- Only an unambiguous completed GBP payout tied to one order can contribute.
create function public.cafe1_mealdeck_reconciliation(_site uuid,_from date,_to date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 perform public.cafe1_assert_finance_manager();
 if _from>_to or _to-_from>366 then raise exception 'Check report dates'; end if;
 with candidates as (
 select o.id,o.total_cents,o.delivery_fee_cents,s.fee,
 (o.status='delivered' and o.payment_status='paid' and coalesce(o.refunded_cents,0)=0
 and o.delivered_at is not null and s.n=1 and s.ok=1 and s.fee between 0 and o.total_cents-o.delivery_fee_cents
 and o.delivery_fee_cents>=0 and not exists(select from public.orders x where x.id<>o.id and x.sumup_transaction_id=o.sumup_transaction_id)) as verified
 from public.orders o cross join lateral (
 select count(*) n,count(*) filter(where status='SUCCESSFUL' and currency='GBP' and settlement_type='PAYOUT' and amount_cents=o.total_cents) ok,min(fee_cents) fee
 from public.sumup_settlements where site_id=_site and transaction_code=o.sumup_transaction_id and nullif(trim(transaction_code),'') is not null
 ) s where o.site_id=_site and o.source='mealdeck' and o.type='delivery'
 and o.status in ('delivered','refunded') and (coalesce(o.delivered_at,o.created_at) at time zone 'Europe/London')::date between _from and _to
 ) select jsonb_build_object('matched',count(*) filter(where verified),'review',count(*) filter(where verified is not true),
 'pence',coalesce(sum(round((total_cents-delivery_fee_cents-fee)*0.15)) filter(where verified),0)) into result from candidates;
 return result;
end $$;
revoke all on function public.cafe1_mealdeck_reconciliation(uuid,date,date) from public,anon;
grant execute on function public.cafe1_mealdeck_reconciliation(uuid,date,date) to authenticated;

-- Packaging is opt-in by site. Only map inventory products absent from recipes.
create table cafe1_inbound.packaging(site_id uuid not null references public.sites,kind text not null check(kind in ('set','cup','lid')),
 item_id uuid not null unique references public.inventory_items,primary key(site_id,kind));
create table cafe1_inbound.hot_drinks(menu_id uuid primary key references public.menu_items);
create table cafe1_inbound.stock_events(movement_id uuid primary key references public.stock_movements,site_id uuid not null,
 sku text not null,change numeric not null,created_at timestamptz not null default now(),sent_at timestamptz);
alter table cafe1_inbound.packaging enable row level security;
alter table cafe1_inbound.hot_drinks enable row level security;
alter table cafe1_inbound.stock_events enable row level security;
create function cafe1_inbound.pack_order() returns trigger language plpgsql security definer set search_path='' as $$
declare r record; cups int;
begin
 select coalesce(sum(i.qty),0) into cups from public.order_items i join cafe1_inbound.hot_drinks h on h.menu_id=i.menu_item_id where i.order_id=new.id;
 for r in select inv.id,inv.cost_per_unit_cents,case when p.kind='set' then 1 else cups end as used
 from cafe1_inbound.packaging p join public.inventory_items inv on inv.id=p.item_id and inv.site_id=p.site_id
 where p.site_id=new.site_id and inv.active and not exists(select from public.recipe_components where inventory_item_id=p.item_id)
 order by inv.id loop
 if r.used>0 then
 update public.inventory_items set quantity_on_hand=quantity_on_hand-r.used,updated_at=now() where id=r.id;
 insert into public.stock_movements(site_id,inventory_item_id,movement_type,quantity_delta,unit_cost_cents,reason,reference_type,reference_id,actor_id)
 values(new.site_id,r.id,'sale',-r.used,r.cost_per_unit_cents,'Order packaging','order',new.id,new.operator_id);
 end if;
 end loop;
 return new;
end $$;
create trigger cafe1_pack_once after update on public.orders for each row
 when(old.inventory_posted_at is null and new.inventory_posted_at is not null) execute function cafe1_inbound.pack_order();

create function cafe1_inbound.stock_event() returns trigger language plpgsql security definer set search_path='' as $$
declare stock public.inventory_items%rowtype;
begin
 select * into stock from public.inventory_items where site_id=new.site_id and id=new.inventory_item_id;
 if not found then return new; end if;
 insert into cafe1_inbound.stock_events(movement_id,site_id,sku,change) values(new.id,new.site_id,stock.sku,new.quantity_delta) on conflict do nothing;
 if stock.quantity_on_hand<=stock.reorder_level then
 insert into public.system_alerts(site_id,severity,category,title,detail,fingerprint)
 values(new.site_id,'warning','inventory','Low stock',stock.name,'cafe1-stock-'||stock.id) on conflict do nothing;
 else
 update public.system_alerts set resolved_at=now() where fingerprint='cafe1-stock-'||stock.id and resolved_at is null;
 end if;
 return new;
end $$;
create trigger cafe1_stock_notification after insert on public.stock_movements for each row execute function cafe1_inbound.stock_event();

create table cafe1_inbound.chat_receipts(digest text primary key,created_at timestamptz not null default now());
alter table cafe1_inbound.chat_receipts enable row level security;
create function public.cafe1_reserve_chat(_hash text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if _hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid message digest'; end if;
 delete from cafe1_inbound.chat_receipts where created_at<now()-interval '2 days';
 insert into cafe1_inbound.chat_receipts(digest) values(_hash) on conflict do nothing;
 return found;
end $$;
revoke all on function public.cafe1_reserve_chat(text) from public,anon,authenticated;
grant execute on function public.cafe1_reserve_chat(text) to service_role;
alter table cafe1_inbound.receipts add column review_summary jsonb;
create function public.cafe1_review_marketplace(_location text,_event text,_summary jsonb) returns void language plpgsql security definer set search_path='' as $$
declare ref text;
begin
 update cafe1_inbound.receipts set review_summary=_summary where location_id=_location and event_id=_event and review_summary is null returning external_order into ref;
 if not found then return; end if;
 insert into public.system_alerts(severity,category,title,detail,fingerprint) values(
 case when _summary->>'status' in ('cancelled','rejected') then 'critical' else 'warning' end,
 'marketplace','Check marketplace tablet',concat(_summary->>'provider',' · ',ref,' · ',_summary->>'status',' · ',_summary->>'total'),
 'hubrise-'||_location||'-'||_event) on conflict do nothing;
end $$;
revoke all on function public.cafe1_review_marketplace(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.cafe1_review_marketplace(text,text,jsonb) to service_role;
