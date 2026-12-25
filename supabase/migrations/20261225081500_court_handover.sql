-- Existing orders and payments remain untouched. No designation is seeded.
alter table public.orders add column jury_handover boolean not null default false;
create table public.jury_operators (
  staff_id uuid primary key references auth.users,
  designated_by uuid not null references auth.users,
  designated_at timestamptz not null default now(),
  expires_on date not null
);
create table public.jury_handovers (
  order_id uuid primary key references public.orders,
  operator_id uuid not null references auth.users,
  verified_at timestamptz not null default now(),
  for_date date not null,
  receipt_hash text not null,
  court smallint not null check (court between 1 and 999),
  policy text not null check (policy in ('covered','later','before_release','saved_card')),
  excess integer not null check (excess >= 0),
  unique(for_date, receipt_hash)
);
alter table public.jury_operators enable row level security;
alter table public.jury_handovers enable row level security;
revoke all on public.jury_operators,public.jury_handovers from public,anon,authenticated;
grant select on public.jury_handovers to service_role;

create function public.cafe1_designate_jury_operator(_staff uuid, _until date)
returns void language plpgsql security definer set search_path='' as $$
declare manager uuid:=auth.uid();
begin
  if manager is null or public.has_role(manager,'admin') is not true then
    raise exception 'Manager required';
  end if;
  if _until is null then
    delete from public.jury_operators where staff_id=_staff;
  else
    if public.has_role(_staff,'staff') is not true or _until < public.cafe1_court_today() then
      raise exception 'Choose a staff member and current or future expiry date';
    end if;
    insert into public.jury_operators(staff_id,designated_by,expires_on) values(_staff,manager,_until)
      on conflict(staff_id) do update set designated_by=manager,designated_at=now(),expires_on=_until;
  end if;
  insert into public.audit_events(actor_id,action,entity_type,entity_id,detail)
    values(manager,'jury.operator','staff',_staff,jsonb_build_object('expires_on',_until));
end $$;
revoke all on function public.cafe1_designate_jury_operator(uuid,date) from public,anon;
grant execute on function public.cafe1_designate_jury_operator(uuid,date) to authenticated;

-- All three entry points use the same exact destinations. The older counter
-- RPC transports the selected room key in its internal table field.
create function public.cafe1_guard_court_order() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  lounge constant text:='Main Jury Lounge — St Albans Crown Court';
  crown constant text:='Jury Rooms — St Albans Crown Court';
  magistrates constant text:='Jury Rooms — St Albans Magistrates'' Court';
  handover public.jury_handovers%rowtype;
begin
  if tg_op='UPDATE' then
    if old.jury_room is not null and (new.jury_handover is distinct from old.jury_handover or new.jury_room is distinct from old.jury_room
      or new.type is distinct from old.type or (old.voucher_holder_id is not null and new.voucher_holder_id is distinct from old.voucher_holder_id)
      or new.courier_provider is not null or new.account_id is not null
      or new.address_line1 is distinct from old.address_line1 or new.address_line2 is distinct from old.address_line2
      or new.city is distinct from old.city or new.postcode is distinct from old.postcode
      or new.court_location is distinct from old.court_location or new.delivery_notes is distinct from old.delivery_notes) then
      raise exception 'Court handover cannot be redirected';
    end if;
    select * into handover from public.jury_handovers where order_id=old.id;
    if found then
      if new.total_cents<>old.total_cents or new.voucher_cents<>old.voucher_cents
          or new.juror_discount_cents<>old.juror_discount_cents then raise exception 'Review the original court receipt'; end if;
      if handover.policy in ('before_release','saved_card') and new.payment_status<>'paid'
         and new.status not in ('pending_payment','cancelled','refunded') then raise exception 'Payment required before release'; end if;
      if old.payment_status='pending' and new.payment_status='paid' and old.sumup_reference is not null
         and (auth.role() is distinct from 'service_role' or old.sumup_checkout_id is null or nullif(trim(new.sumup_transaction_id),'') is null) then
        raise exception 'Verify the open checkout first';
      end if;
    end if;
    if old.jury_room is not null or (old.voucher_holder_id is not null and new.voucher_holder_id is not distinct from old.voucher_holder_id) then return new; end if;
  end if;
  if new.source='counter' and new.jury_room is null and (new.voucher_holder_id is not null or new.pos_terminal='jury') then
    new.jury_room:=case new.table_number when 'crown-lounge' then lounge when 'crown-rooms' then crown when 'magistrates-rooms' then magistrates end;
    if new.jury_room is null then raise exception 'Select a court delivery point'; end if;
    new.type:='delivery';
    new.table_number:=null;
    new.delivery_notes:=null;
  end if;
  if new.jury_room is null and new.voucher_holder_id is null and new.voucher_cents=0 then return new; end if;
  if new.jury_room is null or new.jury_room not in (lounge,crown,magistrates) or new.type<>'delivery'
    or new.delivery_fee_cents<>0 or new.account_id is not null or new.court_location is not null
    or new.courier_provider is not null or new.table_number is not null then raise exception 'Invalid court delivery'; end if;
  new.address_line1:=case when new.jury_room=magistrates then 'St Albans Magistrates'' Court, Bricket Road' else 'St Albans Crown Court, Bricket Road' end;
  new.address_line2:=null; new.city:='St Albans'; new.postcode:='AL1 3JU';
  return new;
end $$;
revoke all on function public.cafe1_guard_court_order() from public,anon,authenticated;
create trigger guard_court_order before insert or update on public.orders for each row execute function public.cafe1_guard_court_order();

-- Serialise against the same account lock as cafe1_record_tab_payment.
create function public.cafe1_tab_receipt_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if nullif(trim(new.reference),'') is null then return new; end if;
  perform 1 from public.accounts where id=new.account_id for update;
  if exists(select from public.account_payments where account_id=new.account_id
    and upper(trim(reference))=upper(trim(new.reference))) then
    raise exception 'Payment reference already recorded on this tab';
  end if;
  return new;
end $$;
revoke all on function public.cafe1_tab_receipt_guard() from public,anon,authenticated;
create trigger guard_tab_receipt before insert on public.account_payments for each row execute function public.cafe1_tab_receipt_guard();

-- Provision only after independently verified provider enrolment and explicit
-- consent to one deliberation excess. Never store a card number, PIN or token.
create table public.jury_card_authorisations (
  id uuid primary key default gen_random_uuid(),
  holder_id uuid not null references public.voucher_holders,
  for_date date not null,
  court smallint not null check(court between 1 and 999),
  maximum_cents integer not null check(maximum_cents>0),
  consent_receipt uuid unique not null,
  consented_at timestamptz not null,
  expires_at timestamptz not null check(expires_at>consented_at),
  revoked_at timestamptz,
  setup_checkout uuid not null unique,
  provider_customer uuid not null,
  used_by uuid unique references public.orders
);
alter table public.jury_card_authorisations enable row level security;
revoke all on public.jury_card_authorisations from public,anon,authenticated;
create unique index jury_single_current_consent on public.jury_card_authorisations(holder_id,for_date)
  where revoked_at is null and used_by is null;

-- A staff handover is a separate, supervised operation. No PIN is disclosed
-- to staff. Restrict the RPC to the server after modifier and session checks.
create function public.cafe1_jury_handover(_actor uuid,_shift uuid,_request jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  today date:=public.cafe1_court_today();
  site constant uuid:='cafe1000-0000-4000-8000-000000000001';
  holder public.voucher_holders%rowtype;
  allocation public.voucher_allocations%rowtype;
  dish public.menu_items%rowtype;
  ticket public.orders%rowtype;
  room text:=_request->>'room';
  choice text:=_request->>'policy';
  court_no integer:=(_request->>'court')::integer;
  receipt text:=upper(trim(_request->>'receipt'));
  receipt_key text;
  line jsonb; priced jsonb:='[]'; extras text; n integer; unit integer; qty integer;
  gross integer:=0; food integer:=0; used integer; funded integer; benefit integer; due integer;
  summary jsonb; consent public.jury_card_authorisations%rowtype;
begin
  if _actor is null or (public.has_role(_actor,'admin') is not true and
      (public.has_role(_actor,'staff') is not true or not exists (
        select from public.jury_operators where staff_id=_actor and expires_on>=today for share))) then
    raise exception 'Manager or designated till staff required';
  end if;
  perform 1 from public.till_shifts where id=_shift and site_id=site and staff_id=_actor and closed_at is null and terminal='jury' for update;
  if not found then raise exception 'Open your own Jury till shift'; end if;
  if (_request->>'verified')::boolean is not true or coalesce(receipt,'') !~ '^[A-Z0-9-]{6,40}$'
      or coalesce(court_no,0) not between 1 and 999 or coalesce(room,'') not in
      ('Jury Rooms — St Albans Crown Court','Jury Rooms — St Albans Magistrates'' Court') then
    raise exception 'Verified court handover required';
  end if;
  receipt_key:=encode(extensions.digest(receipt,'sha256'),'hex');
  if exists(select from public.jury_handovers where for_date=today and receipt_hash=receipt_key) then
    raise exception 'Handover already recorded. Check existing orders.';
  end if;
  select * into holder from public.voucher_holders where upper(code)=upper(trim(_request->>'code')) for update;
  if not found or holder.active is not true or today<holder.valid_from or today>holder.valid_until
    or holder.pin_hash is null or holder.pin_locked_until>now() or public.is_court_working_day(today) is not true
    or not exists(select from public.juror_daily_presence where holder_id=holder.id and for_date=today) then
    raise exception 'Check active Juror ID, PIN setup and today’s verified attendance';
  end if;
  if coalesce(jsonb_array_length(_request->'items'),0) not between 1 and 60 then raise exception 'Check order lines'; end if;
  for line in select value from jsonb_array_elements(_request->'items') loop
    select * into dish from public.menu_items where id=(line->>'menu_item_id')::uuid and active and juror_menu and site_id=site for share;
    qty:=(line->>'qty')::integer;
    if not found or coalesce(qty,0) not between 1 and 50 then raise exception 'Select available jury meals only'; end if;
    select count(*),dish.price_cents+coalesce(sum(price_cents),0),string_agg(name,' · ' order by sort_order,id)
      into n,unit,extras from public.menu_modifiers
      where active and (item_id=dish.id or (item_id is null and category_id=dish.category_id))
        and id in (select value::uuid from jsonb_array_elements_text(line->'modifier_ids'));
    if n<>coalesce(jsonb_array_length(line->'modifier_ids'),0) or unit<0 then raise exception 'Check meal options'; end if;
    gross:=gross+unit*qty;
    if not dish.is_beverage then food:=food+unit*qty; end if;
    priced:=priced||jsonb_build_object('menu_item_id',dish.id,'name',dish.name,'qty',qty,'unit_price_cents',unit,
      'unit_cost_cents',dish.cost_cents,'notes',nullif(concat_ws(' · ',extras,nullif(trim(line->>'notes'),'')),''));
  end loop;
  if gross<1 or gross is distinct from (_request->>'subtotal')::integer then raise exception 'Prices changed. Refresh the till.'; end if;
  select * into allocation from public.voucher_allocations where holder_id=holder.id and for_date=today for update;
  select coalesce(sum(amount_cents),0) into used from public.voucher_redemptions where holder_id=holder.id and for_date=today;
  funded:=least(gross,greatest(0,coalesce(allocation.amount_cents,holder.daily_amount_cents)-used));
  if funded=0 and not public.cafe1_is_juror_daily_participant(holder.id,today) then raise exception 'No available voucher today'; end if;
  benefit:=round(least(food,gross-funded)*0.10);
  due:=gross-funded-benefit;
  summary:=jsonb_build_object('voucher',funded,'discount',benefit,'excess',due);
  if due>0 and (_request->>'card_enabled')::boolean is true then
    select * into consent from public.jury_card_authorisations a
      where a.holder_id=holder.id and a.for_date=today and a.court=court_no and a.maximum_cents>=due
        and a.consented_at<=now() and a.expires_at>now() and a.revoked_at is null and a.used_by is null
        and (a.consented_at at time zone 'Europe/London')::date>=holder.valid_from for update;
  end if;
  if not (_request ? 'confirm') then return summary||jsonb_build_object('saved',consent.id is not null); end if;
  if summary is distinct from _request->'confirm' then raise exception 'Allowance changed. Review again.'; end if;
  if due=0 then choice:='covered';
  elsif choice='saved_card' and consent.id is not null then null;
  elsif coalesce(choice,'') not in ('later','before_release') then raise exception 'Choose a supported excess payment route';
  end if;
  insert into public.orders(site_id,operator_id,till_shift_id,customer_name,customer_phone,type,jury_room,delivery_notes,
    subtotal_cents,delivery_fee_cents,total_cents,voucher_holder_id,voucher_cents,juror_discount_cents,
    source,pos_terminal,status,payment_status,payment_method,loyalty_awarded,jury_handover)
  values(site,_actor,_shift,'Juror','','delivery',room,'Usher · Court '||court_no,
    gross,0,due,holder.id,funded,benefit,'counter','jury',
    case when choice in ('before_release','saved_card') then 'pending_payment' else 'preparing' end::public.order_status,
    case when due=0 then 'paid' else 'pending' end::public.payment_status,case when due=0 then 'voucher' else 'card' end,true,true)
  returning * into ticket;
  insert into public.order_items(order_id,menu_item_id,name,qty,unit_price_cents,unit_cost_cents,notes)
    select ticket.id,l.menu_item_id,l.name,l.qty,l.unit_price_cents,l.unit_cost_cents,l.notes
    from jsonb_populate_recordset(null::public.order_items,priced) l;
  if funded>0 then
    if allocation.id is null then
      insert into public.voucher_allocations(holder_id,for_date,amount_cents,notes)
        values(holder.id,today,holder.daily_amount_cents,'auto daily allowance') returning * into allocation;
    end if;
    insert into public.voucher_redemptions(holder_id,allocation_id,order_id,for_date,amount_cents)
      values(holder.id,allocation.id,ticket.id,today,funded);
    insert into public.voucher_events(holder_id,code,event,actor_id,amount_cents,detail)
      values(holder.id,holder.code,'reserve',_actor,funded,'Verified court handover');
  end if;
  insert into public.jury_handovers(order_id,operator_id,for_date,receipt_hash,court,policy,excess)
    values(ticket.id,_actor,today,receipt_key,court_no,choice,due);
  insert into public.audit_events(actor_id,action,entity_type,entity_id,detail)
    values(_actor,'jury.handover','order',ticket.id,summary||jsonb_build_object('policy',choice,'shift',_shift));
  if choice='saved_card' then
    update public.jury_card_authorisations set used_by=ticket.id where id=consent.id;
    update public.orders set sumup_reference='JURY-'||ticket.id::text where id=ticket.id;
    summary:=summary||jsonb_build_object('card',jsonb_build_object('order',ticket.id,'setup',consent.setup_checkout,
      'customer',consent.provider_customer,'expires',consent.expires_at));
  end if;
  return summary||jsonb_build_object('order_number',ticket.order_number,'policy',choice);
end $$;
revoke all on function public.cafe1_jury_handover(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.cafe1_jury_handover(uuid,uuid,jsonb) to service_role;

create function public.cafe1_jury_operators()
returns table(id uuid,name text,until date)
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or public.has_role(auth.uid(),'admin') is not true then raise exception 'Manager required'; end if;
  return query select r.user_id,coalesce(nullif(p.full_name,''),p.email,'Staff')||' · '||right(r.user_id::text,6),j.expires_on
    from public.user_roles r left join public.profiles p on p.id=r.user_id
    left join public.jury_operators j on j.staff_id=r.user_id
    where r.role='staff' and public.has_role(r.user_id,'admin') is not true order by 2;
end $$;
revoke all on function public.cafe1_jury_operators() from public,anon;
grant execute on function public.cafe1_jury_operators() to authenticated;
