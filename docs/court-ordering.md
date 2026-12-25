# Café 1 St Albans court ordering

## Activation and holds

Merge is code only. Keep publication, store submission, hosted database changes, real orders and payments off during rehearsal. Rehearse the migration in a disposable database first. For a later authorised rollout, back up the affected site and reconcile existing open orders, voucher allocations and outstanding tabs. Apply the court handover migration before enabling the new client. Upgrade the tills together because older builds cannot supply the delivery point. No staff delegations or payment authorisations are seeded.

## Operating the till

- Managers with verified multi-factor authentication can designate or revoke an existing staff member under Juror voucher scheme. Access expires at the end of the chosen London date. Managers and designated staff must operate their own open Jury shift.
- For normal orders use the Jury menu, select one of the three delivery points and let the juror enter their own credentials. Keep the PIN private.
- For a deliberation, select jury meals, then **Deliberation · usher handover**. Verify the officer's slip, voucher instruction, extras and allergy notes. Enter the ID, court number, juror rooms and a unique slip reference. Use no case details. Verification is a staff attestation backed by the existing same-day attendance record. The software does not verify the officer's identity against an external court system.
- The preview makes no sale. The server rechecks eligibility, current prices and remaining allowance at confirmation. A changed allowance requires another review. The reference is unique across the site for that court day. After an interrupted confirmation, check existing tickets before retrying with the same reference. Never issue another reference for the same slip.
- A covered meal is settled through the voucher. No zero-value payment is recorded. A positive excess includes the scheme discount only on eligible food. The weekly claim continues to include only settled, eligible redemptions. Reconcile outstanding balances before finalising the claim.
- **Hold** keeps a ticket out of preparation until verified payment. **Prepare now** creates an outstanding balance. The juror can open **Usher orders** on the jury sign-in screen with their ID and PIN without starting another order. The panel clears after three minutes or when the page is hidden. This is an in-app notice only. Never include court or juror details on a lock screen. Review unpaid balances daily, especially before the ID expires.
- **Saved card** stays unavailable by default. A manager cannot grant card consent. For all unmatched, interrupted or uncertain card attempts, check the provider using the original order reference before doing anything else. Never retry a charge or take a second payment while the outcome is unknown.
- Select Judges’ Room before building the basket. Choose the judge's current tab and check the duplicate warning and projected balance. For payment, complete manager multi-factor authentication, open Tab accounts, filter to judges and balances due, verify the receipt and record its reference once. A part-payment reduces the balance. Settling the remainder closes outstanding charges. Expired tabs remain available for reconciliation.

## Payment prerequisites for a separately approved release

Keep both environment switches absent or false. Do not enable either until checkout, cancellation, reconciliation, provider downtime and refund paths have been tested against an approved sandbox.

- `CAFE1_JURY_CHECKOUT_ENABLED` allows a juror to open the existing SumUp checkout for the exact outstanding excess after PIN verification.
- `CAFE1_JURY_SAVED_CARD_ENABLED` requires verified merchant support for merchant-initiated charges, a secure enrolment process and explicit, withdrawable prior consent for one excess, a court, a date and a maximum. The integration expects a trusted enrolment service to verify a SumUp recurring setup checkout, retain consent evidence, and provision the server-only authorisation. That enrolment service is not connected. Never populate authorisations from staff-entered card details. The app checks the setup, customer and merchant, reserves the one-use permission and sends no token to the browser. The order stays held until payment is verified. A failed attempt requires review.

## Reversal

Disable both switches and revoke designations before suspending handovers. Reconcile any pending provider checkouts and held voucher amounts by order ID. Retain the audit, authorisation and settlement records. Keep the delivery guards in place. Do not restore a client that offers collection for jurors or roll back by deleting transactions.
