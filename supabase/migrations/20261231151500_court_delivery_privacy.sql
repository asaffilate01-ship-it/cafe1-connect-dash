-- Release alongside the approved-member server read. Admin management stays in place.
drop policy if exists "Anyone can read active locations" on public.court_delivery_locations;
revoke all privileges on public.court_delivery_locations from anon;
revoke truncate, references, trigger on public.court_delivery_locations from authenticated;
