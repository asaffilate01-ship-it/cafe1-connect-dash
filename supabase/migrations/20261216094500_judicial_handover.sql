-- Register existing judicial accounts before enabling web checkout.
alter table public.accounts add column if not exists judicial_until date;
create or replace function public.cafe1_judicial_until(_account uuid)
returns date language sql stable security definer set search_path=''
as $$ select judicial_until from public.accounts where id=_account and active $$;
revoke all on function public.cafe1_judicial_until(uuid) from public,anon,authenticated;
grant execute on function public.cafe1_judicial_until(uuid) to service_role;

create or replace function public.cafe1_judicial_handover()
returns trigger language plpgsql security definer set search_path='' as $$
declare expires date;
begin
 if tg_op='UPDATE' and old.pos_terminal='judge' and new.account_id is distinct from old.account_id then
   raise exception 'Cannot change the account for a judicial charge';
 end if;
 if new.account_id is null then return new; end if;
 select judicial_until into expires from public.accounts where id=new.account_id;
 if expires is null then return new; end if;
 if (tg_op='INSERT' or new.scheduled_for is distinct from old.scheduled_for or new.account_id is distinct from old.account_id) and expires < (greatest(now(),new.scheduled_for) at time zone 'Europe/London')::date then
   raise exception 'Judicial account has expired';
 end if;
 if new.jury_room is not null or coalesce(new.voucher_cents,0)>0 or new.courier_provider is not null then
   raise exception 'Incompatible judicial order';
 end if;
 if new.type <> 'dine_in' or coalesce(new.delivery_fee_cents,0)<>0 then
   raise exception 'Use the internal judges room handover';
 end if;
 new.pos_terminal:='judge';
 new.court_location:='Judges room';
 new.table_number:=null;
 new.address_line1:=null; new.address_line2:=null; new.postcode:=null; new.city:=null;
 new.delivery_notes:=null;
 return new;
end $$;
revoke all on function public.cafe1_judicial_handover() from public,anon,authenticated;
create trigger cafe1_judicial_handover before insert or update of account_id,type,pos_terminal,court_location,jury_room,voucher_cents,courier_provider,address_line1,address_line2,postcode,city,delivery_notes,scheduled_for on public.orders for each row execute function public.cafe1_judicial_handover();
