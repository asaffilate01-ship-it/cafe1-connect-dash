-- Match managed migration 0011 on new Supabase databases.
CREATE OR REPLACE FUNCTION public.cafe1_judicial_handover()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare expires date; recheck boolean := true;
begin
 if tg_op='UPDATE' then
   if old.pos_terminal='judge' and old.account_id is not null
      and new.account_id is distinct from old.account_id then
     if new.account_id is not null then
       raise exception 'Cannot change the account for a judicial charge';
     end if;
     if not (new.status::text in ('cancelled','refunded') or new.payment_status::text in ('paid','refunded')) then
       raise exception 'Cancel or settle a judicial charge before removing its account';
     end if;
   end if;
   recheck := new.scheduled_for is distinct from old.scheduled_for
           or new.account_id is distinct from old.account_id;
 end if;
 if new.account_id is null then return new; end if;
 select judicial_until into expires from public.accounts where id=new.account_id;
 if expires is null then return new; end if;
 if recheck and expires < (greatest(now(),new.scheduled_for) at time zone 'Europe/London')::date then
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
end $function$;
revoke all on function public.cafe1_judicial_handover() from public,anon,authenticated;
