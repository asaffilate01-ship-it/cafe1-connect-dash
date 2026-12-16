-- Manager-only review in a trusted database console. No personal details, writes or payment actions.
-- This matches the migration preflight across ALL sites. Keep results private.
with pending as (
 select id, site_id, order_number, created_at, scheduled_for, status, source, payment_status,
        payment_method, total_cents, refunded_cents, inventory_posted_at, voucher_cents,
        account_id, sumup_transaction_id, sumup_checkout_id, delivered_at, cancelled_at
 from public.orders where status in ('paid','preparing','ready')
)
select o.site_id, o.order_number,
       o.created_at at time zone 'Europe/London' as ordered_local,
       o.scheduled_for at time zone 'Europe/London' as scheduled_local,
       o.source, o.status, o.payment_status, o.payment_method,
       o.total_cents, o.refunded_cents, o.voucher_cents,
       o.account_id is not null as has_tab,
       nullif(trim(o.sumup_checkout_id),'') is not null as has_checkout,
       nullif(trim(o.sumup_transaction_id),'') is not null as has_sumup_transaction,
       pay.entries, pay.recorded_pence, pay.provider_references,
       payout.matches as matching_sumup_payouts,
       lines.units, o.inventory_posted_at is not null as stock_posting_marked,
       stock.movements as linked_stock_movements,
       o.delivered_at is not null as delivery_timestamp,
       o.cancelled_at is not null as cancellation_timestamp,
       case
         when o.refunded_cents>0 or o.cancelled_at is not null then 'Compare cancellation and refund history'
         when o.account_id is not null or o.voucher_cents>0 then 'Compare tab or voucher ledger'
         when pay.entries=0 and payout.matches=0 then 'Find original receipt and provider record'
         when pay.entries>0 and pay.recorded_pence<>o.total_cents then 'Reconcile recorded payment amounts'
         when payout.matches>1 then 'Check duplicate settlement references'
         else 'Check receipt and handover evidence'
       end as review
from pending o
cross join lateral (
 select count(*) entries,coalesce(sum(amount_cents),0) recorded_pence,
        count(nullif(trim(provider_transaction_id),'')) provider_references
 from public.order_payments where order_id=o.id
) pay
cross join lateral (
 select count(*) matches from public.sumup_settlements s where s.site_id=o.site_id
 and s.transaction_code=nullif(trim(o.sumup_transaction_id),'') and s.settlement_type='PAYOUT'
 and s.status='SUCCESSFUL' and s.currency='GBP' and s.amount_cents=o.total_cents
) payout
cross join lateral (
 select coalesce(sum(qty),0) units from public.order_items where order_id=o.id
) lines
cross join lateral (
 select count(*) movements from public.stock_movements where site_id=o.site_id
 and reference_type='order' and reference_id=o.id
) stock
order by o.created_at,o.order_number;
