revoke execute on function public.cafe1_stage_range(jsonb) from public, anon;
create index if not exists cafe1_market_actions_ticket_time on cafe1_inbound.market_actions(ticket, at_time);
