-- Staff screens share acknowledgements. A version is valid for one line revision only.
create table public.cafe1_kitchen_checks (
 line_id uuid primary key references public.order_items(id) on delete cascade,
 order_id uuid not null references public.orders(id) on delete cascade,
 revision uuid not null default gen_random_uuid(),
 checked boolean not null default false,
 changed_at timestamptz not null default now(),
 changed_by uuid
);
create index cafe1_kitchen_checks_order on public.cafe1_kitchen_checks(order_id);
alter table public.cafe1_kitchen_checks enable row level security;
revoke all on public.cafe1_kitchen_checks from public,anon,authenticated;
grant select on public.cafe1_kitchen_checks to authenticated;
create policy kitchen_check_staff_read on public.cafe1_kitchen_checks for select to authenticated
 using ((public.has_role(auth.uid(),'staff') or public.has_role(auth.uid(),'admin'))
 and exists(select 1 from public.orders o where o.id=order_id));

create function public.cafe1_reset_changed_line() returns trigger language plpgsql
security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.order_id is distinct from old.order_id then
   raise exception 'Move an item by replacing it on the correct order';
 end if;
 if tg_op='UPDATE' and row(new.name,new.qty,new.notes,new.menu_item_id,new.category_label)
   is not distinct from row(old.name,old.qty,old.notes,old.menu_item_id,old.category_label) then return new; end if;
 -- Serialize edits and readiness against the same parent row.
 perform 1 from public.orders where id=case when tg_op='DELETE' then old.order_id else new.order_id end for update;
 if exists(select 1 from public.orders where id=case when tg_op='DELETE' then old.order_id else new.order_id end and status='ready') then
   raise exception 'Return ticket to preparation before editing lines';
 end if;
 if tg_op='DELETE' then return old; end if;
 insert into public.cafe1_kitchen_checks(line_id,order_id) values(new.id,new.order_id)
 on conflict(line_id) do update set checked=false,revision=gen_random_uuid(),changed_at=now(),changed_by=null;
 return new;
end $$;
revoke all on function public.cafe1_reset_changed_line() from public,anon,authenticated;
create trigger cafe1_check_line_revision after insert or update or delete on public.order_items
 for each row execute function public.cafe1_reset_changed_line();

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
 elsif new.status='ready' then
   if old.status is distinct from 'preparing' or new.payment_status in ('failed','refunded')
      or not exists(select 1 from public.order_items where order_id=new.id)
      or exists(select 1 from public.order_items i left join public.cafe1_kitchen_checks k
        on k.line_id=i.id and k.order_id=i.order_id
        where i.order_id=new.id and (k.checked is not true or i.qty<=0))
   then raise exception 'Check every current item before marking ready'; end if;
 end if;
 return new;
end $$;
revoke all on function public.cafe1_kitchen_guard() from public,anon,authenticated;
create trigger cafe1_guard_ready before update of status on public.orders for each row execute function public.cafe1_kitchen_guard();

create function public.cafe1_set_kitchen_check(_order uuid,_line uuid,_revision uuid,_checked boolean,_expected jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare next_revision uuid;
begin
 if auth.uid() is null or (public.has_role(auth.uid(),'staff') or public.has_role(auth.uid(),'admin')) is not true
 then raise exception 'Staff access required'; end if;
 perform 1 from public.orders where id=_order and status='preparing' and coalesce(payment_status,'') not in ('failed','refunded') for update;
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
