-- Safe split of supabase/migrations/20261216102000_shared_kitchen_checks.sql.
-- Applied now: table, permissions, line-revision trigger, backfill, check/read
-- functions, realtime, and the reset of checks when a ticket returns to preparation.
-- DEFERRED until the kitchen screen with tick boxes is published:
--   * refusing "ready" until every line is checked;
--   * refusing line edits (and locking the ticket) while a ticket is "ready".

create table public.cafe1_kitchen_checks (
 line_id uuid primary key references public.order_items(id) on delete cascade,
 order_id uuid not null references public.orders(id) on delete cascade,
 revision uuid not null default gen_random_uuid(),
 checked boolean not null default false,
 changed_at timestamptz not null default now(),
 changed_by uuid
);
create index cafe1_kitchen_checks_order on public.cafe1_kitchen_checks(order_id);
revoke all on public.cafe1_kitchen_checks from public,anon,authenticated;
grant select on public.cafe1_kitchen_checks to authenticated;
grant all on public.cafe1_kitchen_checks to service_role;
alter table public.cafe1_kitchen_checks enable row level security;
create policy kitchen_check_staff_read on public.cafe1_kitchen_checks for select to authenticated
 using (((select public.has_role((select auth.uid()),'staff')) or (select public.has_role((select auth.uid()),'admin')))
 and exists(select 1 from public.orders o where o.id=order_id));

create function public.cafe1_reset_changed_line() returns trigger language plpgsql
security definer set search_path='' as $$
begin
 if tg_op='DELETE' then return old; end if;
 if tg_op='UPDATE' then
   if new.order_id is distinct from old.order_id then
     raise exception 'Move an item by replacing it on the correct order';
   end if;
   if row(new.name,new.qty,new.notes,new.menu_item_id,new.category_label)
     is not distinct from row(old.name,old.qty,old.notes,old.menu_item_id,old.category_label) then return new; end if;
 end if;
 insert into public.cafe1_kitchen_checks(line_id,order_id) values(new.id,new.order_id)
 on conflict(line_id) do update set checked=false,revision=gen_random_uuid(),changed_at=now(),changed_by=null;
 return new;
end $$;
revoke all on function public.cafe1_reset_changed_line() from public,anon,authenticated;
comment on function public.cafe1_reset_changed_line() is
 'Resets the kitchen check for a new or changed ticket line. Blocking edits on ready tickets is deferred until the checking kitchen screen is published.';
create trigger cafe1_check_line_revision after insert or update or delete on public.order_items
 for each row execute function public.cafe1_reset_changed_line();

-- Only lines that have no check row yet; writes to the new table only.
insert into public.cafe1_kitchen_checks(line_id,order_id)
select i.id,i.order_id from public.order_items i join public.orders o on o.id=i.order_id
where o.status in ('preparing','paid','ready') on conflict do nothing;

create function public.cafe1_kitchen_guard() returns trigger language plpgsql
security definer set search_path='' as $$
begin
 if new.status is not distinct from old.status then return new; end if;
 if new.status='preparing' then
   insert into public.cafe1_kitchen_checks(line_id,order_id)
   select id,new.id from public.order_items where order_id=new.id
   on conflict(line_id) do update set checked=false,revision=gen_random_uuid(),changed_at=now(),changed_by=null;
 end if;
 return new;
end $$;
revoke all on function public.cafe1_kitchen_guard() from public,anon,authenticated;
comment on function public.cafe1_kitchen_guard() is
 'Clears kitchen checks when a ticket enters preparation. The every-line-checked rule for "ready" is deferred until the checking kitchen screen is published.';
create trigger cafe1_guard_ready before update of status on public.orders for each row execute function public.cafe1_kitchen_guard();

create function public.cafe1_set_kitchen_check(_order uuid,_line uuid,_revision uuid,_checked boolean,_expected jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare next_revision uuid;
begin
 if auth.uid() is null or (public.has_role(auth.uid(),'staff') or public.has_role(auth.uid(),'admin')) is not true
 then raise exception 'Staff access required'; end if;
 perform 1 from public.orders where id=_order and status='preparing' and payment_status not in ('failed','refunded') for update;
 if not found then raise exception 'Ticket is no longer in preparation'; end if;
 if not exists(select 1 from public.order_items i where i.id=_line and i.order_id=_order
   and jsonb_build_array(i.id,i.menu_item_id,i.qty,i.name,i.notes)=_expected)
 then raise exception 'Ticket contents changed. Review the current item.'; end if;
 update public.cafe1_kitchen_checks set checked=_checked,changed_by=auth.uid(),changed_at=clock_timestamp(),revision=gen_random_uuid()
 where line_id=_line and order_id=_order and revision=_revision returning revision into next_revision;
 if not found then raise exception 'Line changed on another screen. Refresh and check again.'; end if;
 return next_revision;
end $$;
revoke all on function public.cafe1_set_kitchen_check(uuid,uuid,uuid,boolean,jsonb) from public,anon;
grant execute on function public.cafe1_set_kitchen_check(uuid,uuid,uuid,boolean,jsonb) to authenticated;

create function public.cafe1_read_kitchen_checks(_orders uuid[])
returns table(line_id uuid,order_id uuid,revision uuid,checked boolean) language sql stable security invoker set search_path='' as $$
 select k.line_id,k.order_id,k.revision,k.checked from public.cafe1_kitchen_checks k
 where k.order_id=any(_orders)
$$;
revoke all on function public.cafe1_read_kitchen_checks(uuid[]) from public,anon;
grant execute on function public.cafe1_read_kitchen_checks(uuid[]) to authenticated;

do $$begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime' and not puballtables)
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='cafe1_kitchen_checks')
 then alter publication supabase_realtime add table public.cafe1_kitchen_checks; end if;
end$$;