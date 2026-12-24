-- Column only, taken from 20261216094500_judicial_handover.sql. The trigger and
-- function in that file stay unapplied; its ADD COLUMN IF NOT EXISTS will be a no-op later.
alter table public.accounts add column if not exists judicial_until date;