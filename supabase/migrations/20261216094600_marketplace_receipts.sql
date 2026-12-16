create schema if not exists cafe1_inbound;
revoke all on schema cafe1_inbound from public,anon,authenticated;
create table cafe1_inbound.receipts (
 location_id text not null, event_id text not null, external_order text not null,
 event_kind text not null check(event_kind in ('create','update')), event_at timestamptz not null,
 received_at timestamptz not null default now(), processed_at timestamptz,
 primary key(location_id,event_id)
);
alter table cafe1_inbound.receipts enable row level security;
create index cafe1_pending_receipts on cafe1_inbound.receipts(received_at) where processed_at is null;
create function public.cafe1_queue_hubrise(_location text,_event text,_order text,_kind text,_at timestamptz)
returns void language plpgsql security definer set search_path='' as $$
begin
 insert into cafe1_inbound.receipts(location_id,event_id,external_order,event_kind,event_at)
 values (_location,_event,_order,_kind,_at) on conflict do nothing;
 if not found and not exists(select 1 from cafe1_inbound.receipts where location_id=_location and event_id=_event and external_order=_order and event_kind=_kind and event_at=_at) then
   raise exception 'Conflicting HubRise receipt';
 end if;
end $$;
revoke all on function public.cafe1_queue_hubrise(text,text,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.cafe1_queue_hubrise(text,text,text,text,timestamptz) to service_role;
