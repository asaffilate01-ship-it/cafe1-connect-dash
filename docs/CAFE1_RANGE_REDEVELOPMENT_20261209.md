# Café 1 St Albans redevelopment — December 2026

## Scope and launch boundaries
Café 1 is the single in-store merchant, one shared basket and checkout. Keep court/juror/judge eligibility, business tabs, existing SumUp, KDS, order IDs, discounts and recipe data. Do not remove legacy items until manager approval. Display ranges are derived from the existing live catalogue, not a new authoritative price list. New ranges with no active items are not displayed. New recipes, prices, ingredient/allergen data, inventory mappings, modifier prices, availability and VAT must be confirmed before activation. No invented prices or recipes; breakfast egg upgrade explicitly 100 pence. Existing catalogue history is not proof of current price.

## Catalogue acceptance list (not active inventory)
- Café 1 Classics: Breakfast Special fried egg included, scrambled or omelette +100p mutually exclusive; optional fish fingers, toast, tomatoes, sausages, beans, rashers, mushrooms, eggs, hash browns. Egg/cheese/rasher muffin; cheese flan; shepherd's pie; fish and chips; cheese & onion and chicken pasties. Panini and toastie choices all with cheese: chicken, keema, tuna, tomato, onion. Jackets: cheese, tuna, beans, keema, chicken. Sandwiches: cheese & onion, cheese & tomato, chicken mayo, tuna mayo.
- Tarka Box @ Café 1: chicken, meat, paneer and vegetable curries; veg choice chana, daal, aloo palak. Required single rice or naan. Desi breakfast with optional chana and optional one dessert (halwa/kheer); Desi omelette; samosas chicken/veg/meat; Desi bun kebab; naan kebab, naan tikka, naan paneer.
- Paratique @ Café 1: plain, aloo, chicken, cheese & onion, keema parathas. Paneer, chicken, kebab, Krunchy Kebab paratha rolls. Desi, cheese, mushroom, plain omelettes. Avoid duplicate Desi omelette SKU: cross-range visibility requires canonical item ID.
- Souvano @ Café 1: wraps fried chicken, grilled chicken, donner, shawarma, paneer; modifier sauce/salad values pending approval.
- Icova @ Café 1: coffees, chai, iced coffee/chai, matcha, milkshakes; sizes/flavours/milk alternatives pending approval.
- Dulcis @ Café 1: milk cakes, sprinkle cakes, mud pie, brownies, cookies, cakes.
- Moktl @ Café 1: mocktails; flavour list pending.
- Vyta Juices @ Café 1: smoothies and juices; flavour list pending.
- Load’d @ Café 1: plain fries; cheese, keema, fried/grilled chicken, shawarma, donner loaded fries.
- Pastarivo @ Café 1: two pasta types, three sauce options, three topping options (names/prices pending); meat and veg lasagne.
- Nusara @ Café 1: two noodle types, three sauces, three toppings, three Pad Thai variants, two dumpling variants (names/prices pending).
 
## Implementation sequence
1. Manager reconciles existing item/category IDs and price lists. Make additive, site-specific catalogue changes and enforce modifier pricing in the server and SQL, not just UI. Do not create an active product without approved allergens, ingredient and price details. Preserve prior order snapshots and SumUp matching. Audit public/juror/staff availability separately.
2. Single responsive storefront: range navigation, search, sticky basket, accessible modifier sheets, price clarity, order-mode context, empty/offline states. Introduce brand accent tokens after actual logo/artwork approval. Review 360/390/768/1440 widths and keyboard/200% zoom.
3. Till and KDS: product/category ID mapping, station routing, shared order number, print modifiers, queue priority, item availability and stock. Counter, dine-in QR, collection, delivery, and voucher eligibility must all use server-authoritative validation.
4. WhatsApp Cloud API: use approved WABA, phone number and business verification; secure webhook, durable inbox, retention, opt-in and templates; add transactional outbox with leases, dedupe and uncertain-send recovery. Agent order draft via canonical IDs, required modifiers, explicit review, checkout handoff, verified payment then KDS ticket. Service-window and approved template checks for outbound. Separate marketing consent; never use juror details for marketing. No automatic ordering, payment or refund by AI.
5. AI: read-only menu/availability tools, basket draft + server quote, customer confirmation before order, allergy answer only from verified records with human escalation. Operations agents for stock, waste, daily prep, KDS delay and sales summaries; manager approvals for pricing, purchasing and menu changes. MCP tools scoped by site and role, audited, no raw SQL, no secret or unrestricted customer access. Evaluate prompt injection, stale price, duplicate order, allergy unknown, provider outage and tenant boundary before enabling.
6. Native/PWA and operational acceptance, payment and receipt reconciliation, real-device checks, performance and accessibility, deployment/rollback.

## Research references
- Meta WhatsApp Cloud API: https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/
- Meta webhook signing: https://developers.facebook.com/docs/graph-api/webhooks/getting-started/
- OpenAI TypeScript Agents SDK: https://github.com/openai/openai-agents-js (structured tools, handoffs, guardrails, trace evaluation)
- MCP TypeScript SDK: https://github.com/modelcontextprotocol/typescript-sdk (scoped tool/resource protocol, auth)
- ElitaleRestro: https://github.com/tirforge/restro (photo POS, modifiers, KDS, stock)
- Mise: https://github.com/devShakib015/mise (offline-first operational concepts)
- Satisfecho: https://github.com/satisfecho/pos (QR and real-time ordering)
These are design/architecture inspirations, not copied code. Check licences and dependency compatibility before reuse.

## WhatsApp first-phase runbook
Endpoint: /api/public/whatsapp/webhook. Disabled until WHATSAPP_INGEST_ENABLED=true. Configure WABA ID, phone-number ID, app secret and a 32+ character verify token in server secret manager. Subscribe the Meta app to messages; verify challenge and exact-body signature. The receiver persists only matching-account inbound events, deduped by provider phone ID and message ID; no messages are sent, no customer orders are created, no payment is collected. Delivery statuses are not processed in this phase. Schedule and verify 7-day deletion of inbox rows, access controls, audit and privacy notice before activating. Apply migration in a controlled environment and regenerate database types. Provision server-only access token and supported Graph API version, approved templates and optional Flows after acceptance; never put secrets in browser config. Do not enable in production until worker, retention, payment/KDS reconciliation and opt-in/consent tests have passed. No Lovable credits required for this review branch.
