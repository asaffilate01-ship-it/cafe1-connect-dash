# Café 1 St Albans — pricing reconciliation implementation
Review branch only · 16 December 2026 · Based on main 683b3a2e6580e948908d9dc335a2203cf2854753 (merged PR #64 and later website/issued-judge-code PR #68).

**Do not merge, apply to a hosted database, publish, or activate payments before owner approval and acceptance.** The renovation page and all existing release gates remain unchanged. This is a review implementation, not live certification.

## Implemented in the branch

- A single integer-pence line pricing contract and shared online preview/server adapter (court-pricing.ts and checkout-pricing.ts). Uses current catalogue and validated modifiers instead of client discount claims. Pricing snapshot records line funding, not voucher PINs or payment credentials.
- New online orders: one selected retail benefit, verified account identity for restricted promos, largest actual staff/member saving if neither promo nor points is selected, otherwise automatic qualifying free drink when neither staff nor member saves money. Deal prices and chosen upgrades are excluded from retail offers. Approved internal staff delivery is independent from a zero-rate discount. Only personal merchandise spend earns points; only fully personally paid standalone qualifying drink bases earn stamps.
- Jury: food-first funding allocation, 10% of remaining eligible food, no drinks discount or retail stacking; daily funded amounts continue to derive from the existing locked ledger, which implements standard 571p and authorised 1217p days and daily participation. No new voucher values are issued by this work. Online checkout and counter use the same reserve/attach RPCs. The customer must reconfirm after an allowance/basket price change.
- Judges and other house tabs: no retail/voucher stacking, preserve issued judge-code and Judges' Room fulfilment rule. Zero credit is a real limit, and new website/till tab charges serialise on the same account row and account-credit balance; existing settled/linked orders are not repriced.
- Till: transaction-priced secure RPC with expected total, required modifier validation and replay scoped to shift. Recognises the existing value-deal definition, uses food-first funding, disallows mixing manual discounts with vouchers or tabs, and allocates manual discounts only to non-deal items. The original secure RPC signature remains as a compatibility wrapper. Till cash/reader/finalisation accounting, idempotency keys and audit events are retained.
- Additive migration 20261216120000_court_pricing_reconciliation.sql adds nullable pricing snapshots to new orders only, attaches new online voucher holds within the insert transaction, atomically debits chosen promo/loyalty benefits, releases those benefits on authoritative pending-to-failed transitions, and preserves historic price fields and records. SQL unit funding allocation and TS reference both use deterministic largest remainder rounding.

## Pricing examples (proposed policy, synthetic)

| Basket/benefit | Voucher | Excess food discount | Personal amount | Tab |
|---|---:|---:|---:|---:|
| £6 included water/squash meal deal, standard juror | £5.71 | £0.03 | £0.26 | — |
| £8 food + £2 drinks, standard juror | £5.71 | £0.23 | £4.06 | — |
| £5 food + £3 drinks, standard juror | £5.71 | £0.00 | £2.29 | — |
| £15 food + £2 drink, authorised extended allowance | £12.17 | £0.28 | £4.55 | — |
| £6 meal deal + £4 extra with 10% retail discount | — | — | £9.60 | — |
| £10 eligible food, 15% staff + £2 member | — | — | £8.00 (member only) | — |
| £10 judge tab, no gratuity | — | — | £0.00 | £10.00 |
| £3 coffee + 50p add-on, one free-drink reward | — | — | £0.50; base free | — |
| £2 eligible food + £6 deal, 50-point reward | — | — | Reward unavailable; no points spent | — |

## Owner decisions, still pending (not live defaults)

1. Food-first versus drinks-first or prorated allowance: implemented food-first on the review branch; £8 food/£2 drinks differs (£4.06 vs £3.86 vs £3.95). Confirm the contract.
2. Meal deals: protect the full selected deal including paid upgrades from all retail offers; 10% juror excess-food discount still applies. Confirm whether upgrades should instead be eligible and how paid beverage modifiers are categorised (the current catalogue lacks an explicit beverage flag on modifiers).
3. Retail priority: explicit promo or full-value points overrides automatic staff/member; otherwise greatest staff/member saving wins (staff wins ties), then free-drink if no saving. Confirm whether staff must take priority, whether free drinks should be explicitly selectable, and whether deal purchases earn points.
4. Judge/business tabs: no voucher, manual retail, promo, loyalty spend/earn or gratuity on tab charges. Confirm separate approved account prices, internal room rules and zero limit semantics.
5. Distinguish Café 1 employees vs court staff; do not invent staff rates. Confirm code/account method for verifiable till beneficiaries. Current till has operator auth but no authorised customer identity handoff for customer member/staff/points/promo; do **not** use the operator's own identity or an editable email as a substitute. These till retail modes are not yet wired. Implement a short-lived customer-generated code/QR linked to a verified account and single basket next, then use the same transactional data contract.
6. Refund/reward and claims: new snapshots contain original funding; no automated line-return/partial-refund claim adjustment or same-day reinstatement is implemented. Existing full-refund and claim queries are intentionally unchanged; finance must decide how to adjust locked weekly claims and restore redeemed rewards. Existing claims must never be resubmitted. Require review before launch.
7. Pricing preview/settlement acceptance: confirm catalogue data and operational role permissions, including direct menu RLS, physical receipt/KDS, operator and customer flows. Confirm how stale or changed price quotes are refreshed/reconfirmed; present server mismatch instead of silently charging a new amount.

## Evidence and limits

- `npm ci --ignore-scripts --no-audit --no-fund` installed the locked graph without changing manifest or lockfile. `npm audit --omit=dev --audit-level=high`: 0 vulnerabilities.
- `npm run check`: the application check (dependency/migration/capability/watcher/SEO/PWA, build, typecheck, lint, Vitest/node scripts, bundle/build-output/routes) passed before final SQL/snapshot hardening; rerun on exact final commit. 266 Vitest tests + 140 script tests at the last full check (64 pricing contract cases within the script tests including 1,800 reference parity combinations). Three pre-existing React refresh warnings, no lint errors.
- `scripts/fixtures/court-pricing-postgres.mjs`: tests actual new migration in disposable PGlite with synthetic minimal schema and mocked existing voucher and role boundaries. 32 assertions, including line-funding totals, no stacking, same shift retry, mismatched expected total rollback, zero-limit tab, debit/release and atomic voucher attach. Does not replace applying the full real Supabase migration history, pgTAP, role/RLS and multi-connection concurrency tests. Optional execution: install @electric-sql/pglite in a temporary directory outside repository and set PGLITE_MODULE to its absolute dist/index.js; run `node scripts/fixtures/court-pricing-postgres.mjs`.
- Added Supabase pgTAP suite for new RPC, grants, triggers and food-first arithmetic; not run against full migration history here (Supabase CLI/container unavailable). Do not use the mock fixture as proof of production database isolation.
- Existing Playwright desktop/mobile test run with fake Supabase endpoint could not start Chromium (system executable missing; browser download blocked). Browser/UI acceptance is outstanding.
- Website order item insertion and real provider checkout lifecycle are not fully transactional; full failure/recovery and concurrent quote/payment tests remain deployment blockers. Legacy records have no pricing snapshot and must keep their historic settlement/refund interpretation.
- No hosted data, live payment, real voucher redemption, claim, release promotion or Lovable credit was used.

## Next review gates
Owner decision signoff → trusted till customer handoff → finalised refund/claim adjustment contract → full fresh Supabase reset/pgTAP + multi-session tests, exact SHA CI and browser/physical till/reader/KDS tests → separately authorised release. No automatic deployment.
