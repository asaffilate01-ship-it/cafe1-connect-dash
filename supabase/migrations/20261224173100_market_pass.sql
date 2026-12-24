-- This is a kitchen handover. No payment or courier operations.
create table cafe1_inbound.market_tickets(
 id uuid primary key default gen_random_uuid(), location text not null, external_id text not null,
 event_at timestamptz not null, received timestamptz not null default now(), snapshot jsonb not null,
 state text not null default 'review' check(state in ('review','preparing','ready','hold','closed')),
 checked int[] not null default '{}', revision uuid not null default gen_random_uuid(),
 unique(location,external_id)
);
create table cafe1_inbound.market_actions(
 ticket uuid references cafe1_inbound.market_tickets, action text not null, line_no int, actor uuid, at_time timestamptz default now()
);
alter table cafe1_inbound.market_tickets enable row level security;
alter table cafe1_inbound.market_actions enable row level security;
revoke all on cafe1_inbound.market_tickets,cafe1_inbound.market_actions from public,anon,authenticated;
create function public.cafe1_market_receive(_location text,_event text,_order text,_snapshot jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare ts timestamptz; prev cafe1_inbound.market_tickets%rowtype; tid uuid; next_state text;
begin
 select event_at into strict ts from cafe1_inbound.receipts where location_id=_location and event_id=_event and external_order=_order;
 perform pg_advisory_xact_lock(hashtext(_location||'/'||_order));
 select * into prev from cafe1_inbound.market_tickets where location=_location and external_id=_order for update;
 next_state:=case when _snapshot->>'state'='review' and jsonb_array_length(_snapshot->'items')>0 then 'review' else 'hold' end;
 if found then
  if prev.event_at>ts or prev.snapshot=_snapshot then
    update cafe1_inbound.market_tickets set event_at=greatest(event_at,ts) where id=prev.id;
    return;
  end if;
  if prev.state='closed' then return; end if;
  if prev.state in ('preparing','ready') or prev.event_at=ts then next_state:='hold'; end if;
  update cafe1_inbound.market_tickets set event_at=ts,snapshot=_snapshot,checked='{}',revision=gen_random_uuid(),state=next_state where id=prev.id returning id into tid;
 else
  if ts<now()-interval '12 hours' then next_state:='hold'; end if;
  insert into cafe1_inbound.market_tickets(location,external_id,event_at,snapshot,state) values(_location,_order,ts,_snapshot,next_state) returning id into tid;
 end if;
 insert into cafe1_inbound.market_actions(ticket,action) values(tid,'receive-'||next_state);
end $$;
revoke all on function public.cafe1_market_receive(text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.cafe1_market_receive(text,text,text,jsonb) to service_role;

create function public.cafe1_market_pass(_id uuid default null,_revision uuid default null,_action text default 'list',_line int default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t cafe1_inbound.market_tickets%rowtype; n int;
begin
 if (public.has_role(auth.uid(),'staff') or public.has_role(auth.uid(),'admin')) is not true then raise exception 'Staff only'; end if;
 if _action is distinct from 'list' then
  select * into strict t from cafe1_inbound.market_tickets where id=_id and revision=_revision for update;
  n:=jsonb_array_length(t.snapshot->'items');
  if _action='start' and t.state='review' and n>0 then t.state:='preparing';
  elsif _action='toggle' and t.state='preparing' and _line>=0 and _line<n then
    if _line=any(t.checked) then t.checked:=array_remove(t.checked,_line); else t.checked:=array_append(t.checked,_line); end if;
  elsif _action='ready' and t.state='preparing' and n>0 and cardinality(t.checked)=n then t.state:='ready';
  elsif _action='handover' and t.state='ready' then t.state:='closed';
  elsif _action='tablet' and t.state in ('hold','review') then t.state:='closed';
  else raise exception 'Review the current marketplace ticket'; end if;
  update cafe1_inbound.market_tickets set state=t.state,checked=t.checked,revision=gen_random_uuid() where id=t.id;
  insert into cafe1_inbound.market_actions(ticket,action,line_no,actor) values(t.id,_action,_line,auth.uid());
 end if;
 return (select coalesce(jsonb_agg(x order by received),'[]'::jsonb) from (select id,revision,external_id,received,snapshot,state,checked from cafe1_inbound.market_tickets where state<>'closed')x);
end $$;
revoke all on function public.cafe1_market_pass(uuid,uuid,text,int) from public,anon;
grant execute on function public.cafe1_market_pass(uuid,uuid,text,int) to authenticated;
