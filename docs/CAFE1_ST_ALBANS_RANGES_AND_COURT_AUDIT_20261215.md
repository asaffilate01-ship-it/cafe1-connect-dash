# Café 1 St Albans — range and court ordering audit, 15 December 2026

Scope: source at main ca1b238ea77344ba81b68bc3c413dd2fab5bbab9, plus review changes in this branch. No hosted database change, publication, court data, live payment or claim submission. Café 1 Connect is the maintained St Albans repository (the older cafe1st snapshot is from August). The live website and operator accounts were not accessible for acceptance.

## Existing wiring and gaps

| Flow | Source evidence | Result / outstanding |
| --- | --- | --- |
| Juror batch | juror-admin.functions.ts, juror-spreadsheet.ts, migration 20261102161500 | ID import, activation, 12-week validity, £5.71 sitting-day ledger; check applied migration and test Excel, duplicates, invalid rows |
| Daily opt-in | cafe1_is_juror_daily_participant, reserve_juror_voucher | Actual settled use (not PIN creation/browse); pending/cancelled/refunded excluded; verify same-day split and refund/retry at POS and online |
| Voucher redemption | vouchers.functions.ts, orders.functions.ts, till RPCs | PIN, reservation token, daily cap, optional attendance, food-only excess discount; no real redemption tested. Review explicit payment/offer/discount allocation on mixed food/drink and bundles |
| Jury menu | jury-menu.tsx, GatedMenuList | Previous public URL flag exposed jury items; public loader now excludes private items, createOrder requires server-verified ID for private item. Direct public DB reads still require policy review and gated data migration; do not certify data confidentiality solely from UI |
| Claims | juror-claims.ts, get_juror_claim_rows, admin.vouchers.tsx | Actual paid/on-account ledger, itemised weekly reporting, CSV reconciliation, UK dates; finance must test partial refund adjustment, actual receipts, weekly lock/duplicate reconciliation and Jury Office signoff |
| Judges | judges.tsx, judges-menu.tsx, accounts.functions.ts, judge-tab.functions.ts | Shared sign-in + account codes, staff/manager permissions, Friday billing and account tabs; test credit-limit races online, statements, partial settlement/cancellation, duplicate/retry and existing accounts. No password rotation |
| Court staff | court-staff.functions.ts, admin.court-staff.tsx | Verified signup, approved membership, configurable default/individual rates; checkout now checks verified identity/email linkage and configured internal delivery point. Test approved/pending/revoked/changed email and zero-percent membership |
| Approved members | admin.customer-discounts.tsx, checkout.functions.ts, orders.functions.ts | Percent/fixed/free delivery; prior arbitrary contact-email eligibility fixed to verified signed-in email. Confirm operational effect: guest contact email no longer qualifies for automatic named-member discount |
| Offers and promos | admin.promos.tsx, validatePromo and consume_promo_use | Public validation, server repricing and atomic usage claim. Review rollback on payment/order failure, targeted-code verified identity and stacking across voucher, staff, member and loyalty. Documentation says no stacking with court/member rates but implementation currently adds them; confirm business policy before changing it |
| Daily specials / loyalty / KDS | promos, promo carousel, menu items, cart, counter pricing, existing KDS | Keep current routes. New required paid/free modifiers use existing server price lookup and note/ticket path. Test all variants on till and KDS |
| Release | GitHub 7 Dec push at main SHA | Production application 47834964520 failed npm ci; database migrations and pgTAP succeeded; browser and CodeQL failed same install; companion failed Expo compatibility check. Manifest pin restored from 2.28.0 to lockfile 2.26.5, preserving lock and security overrides. Companion dependencies need a separately validated compatible lockfile update. |

## Agreed juror workflow (latest November instructions)

- Jury Office sends anonymous Juror IDs in Excel Thursday/Friday; authorised staff activate for 12 weeks. No names or personal contact information required.
- Standard £5.71 per eligible sitting day, reset daily; unused allowance not carried forward, paid or claimed. Extended allowance only where already authorised. PIN setup and browsing do not count as use.
- One daily shared balance for counter and online, actual paid voucher redemptions only, multiple orders allowed within cap, no duplicate or hybrid reimbursement. PIN for redemption and optional approved attendance QR; public small portions available to all.
- Voucher first, then 10% eligible non-beverage food excess; customer pays final shortfall, no cash for unused balance. Keep separate line amounts on receipt.
- Delivery only approved rooms/lounges at St Albans Crown and Magistrates courts; counter/lobby workflow subject to Jury Office procedures.
- Itemised report each week: Juror ID, date/time London, order/receipt number, amount actually used and reconciliation of duplicates/refunds; submit approved lump-sum claim only after review.

## New storefront

12 branded experiences, exact requested Tarvo spelling provisionally, one cart and checkout. Explicit brand-prefixed categories take precedence; current unambiguous category names map to ranges; miscellaneous products remain in Café 1 Classics. Do not mark a range as stocked merely because its link is visible. Actual active catalogue items drive filters. Dulcis Cakes link provisionally uses https://dulciscakes.com/ (public listing consistent with cakes/confectionery; confirm destination and control before release). External ordering uses separate checkout.

### Menu manager workflow

1. Create a hidden item, choose explicit branded category, set approved Small base price, portion/recipe note, allergens, availability and KDS station.
2. Configure Small/Regular (one required choice; Small zero surcharge, Regular approved difference). Add toppings, sauces, fillings, substitutions and upgrades using existing modifier editor.
3. For a meal deal use item base price ≤ £6, configure included Water/Squash (one required, no extra charge). The public deal filter requires this configuration; any paid mandatory supplement other than optional Regular selection conservatively excludes the deal. A Regular upgrade may exceed £6.
4. Review required modifier groups and allergen/recipe info, then activate. Item-level options shown in admin, public/jury/judges all share customisation. Do not invent prices, photos, allergens or stock. Offer example only: £5.71 small deal (water/squash) and £6+ regular where approved; £6 small with £5.71 allowance leaves 29p before applicable food-only discount.
5. Existing items and historical names/prices, old voucher records and account balances are not migrated or changed by this branch.

## Acceptance checklist before merge or activation

- Confirm Dulcis URL, brand spelling, approved brand/category mapping, actual item list with Small/Regular prices and recipe cost/allergen notes. Publish only approved data.
- 360px phone, landscape phone, tablet portrait/landscape, desktop: kitchen navigation, real menu filters, sticky cart, no horizontal overflow, loading/error/empty states, keyboard controls. No fake catalogue or sample order.
- Public small and regular both purchasable, required size selection, modifiers and separate cart lines, server rejects missing/foreign/duplicate options, drink inclusion, out-of-stock, correct KDS/receipt notes; judges and jurors use same customisation.
- £5.71 exact basket, smaller partial redemption + second purchase same day, £6 meal, food vs beverage-only excess, paid top-up, failed charge cleanup, expired/revoked/PIN retry expiry, simultaneous till and website redemption, weekend/bank holiday, daily reset and claim reconciliation.
- Verify public route cannot render jury items; protect direct REST menu-data reads with independent RLS review before signoff. Confirm anonymous, juror, judge, customer, staff and admin permissions; no voucher/discount secrets in logs.
- Judges existing secure login/tab code, credit limits, Friday statements, paid/unpaid/retry/cancel/settle; no voucher + tab charge.
- Approved court staff and members with confirmed email, wrong/missing confirmation, changed email, revoked/denied, internal delivery active/invalid room; promo dates, min spend, limits, stacking policy, loyalty and refunds.
- Verify configured min order doesn't block approved small or jury deals. Kitchen/till/printer plus SumUp sandbox/actual supervised transaction; compare receipt, daily claim and Friday statements.
- Preserve 28-gate release record and approval state. Exact-SHA full CI (including dependency audit and browser), database migration and live operating evidence required. No promotion of claims or payments based on this review alone.

## Validation

Local Node 24 logic assertions for the range map, required portion options and included drink deals passed; full dependencies unavailable in scratch (Git HTTPS checkout failed certificate verification). GitHub CI is the required full type/lint/test/build/browser/DB gate; do not describe it as passing before results return.
