import assert from "node:assert/strict";
// Server-only. Omniqora supplies a scoped service owner and an isolated journal.
// No provider API, inbox, private record, phone registration or checkout is opened.
export const product = "epos";
export async function runWorker(port) {
  if (
    !port ||
    port.mode !== "synthetic" ||
    port.product !== product ||
    port.live !== false ||
    port.protocol !== "service-v1" ||
    typeof port.enquire !== "function"
  )
    throw Error("Incorrect or active worker binding");
  const inputDefaults = { kind: "text", text: "view menu" };
  let input = inputDefaults;
  const snapshot = {};
  const ref = crypto.randomUUID();

  const { nextOrderStep } = await import("../src/lib/whatsapp-order.ts");
  const basket = {
    site: "cafe1",
    audience: "public",
    identityVerified: false,
    mode: "pickup",
    basketVersion: "1",
    extrasReviewed: true,
    amountDue: 920,
    settled: false,
  };
  assert.equal(nextOrderStep({ ...basket, audience: "juror" }), "secure-portal");
  assert.equal(nextOrderStep(basket), "confirm-items-fees-and-total");
  snapshot.totalPence = basket.amountDue;
  snapshot.sourceRevision = basket.basketVersion;
  assert.equal(
    nextOrderStep({ ...basket, confirmedVersion: "1", orderId: ref }),
    "create-hosted-checkout",
  );
  // The source owns the inputs. The server derives the outgoing intent and quote.
  const reply = await port.enquire(input, snapshot);
  assert.equal(reply.action, "menu");
  return reply;
}

// Server entry point for a claimed source event. Only the trusted consumer supplies
// claim() and the bound SDK. Do not expose this as an HTTP handler.
export async function processClaim(port, eventId) {
  const job = port?.binding;
  if (
    !job ||
    job.product !== product ||
    job.protocol !== "service-v1" ||
    job.mode !== "test" ||
    job.live !== false ||
    !job.tenant ||
    !job.scope ||
    !/^\d{3,30}$/.test(job.phoneId) ||
    !/^\d{3,30}$/.test(job.wabaId) ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId)
  )
    throw Error("Test binding required");
  const row = await port.claim(eventId);
  if (
    !row ||
    row.sourceVerified !== true ||
    row.synthetic !== true ||
    row.eventId !== eventId ||
    row.product !== product ||
    row.tenant !== job.tenant ||
    row.scope !== job.scope ||
    row.phoneId !== job.phoneId ||
    row.wabaId !== job.wabaId ||
    !Number.isSafeInteger(row.revision) ||
    row.revision < 0 ||
    typeof row.session !== "string" ||
    !row.session
  )
    throw Error("Unverified source event");
  const ctx = { eventId, session: row.session, revision: row.revision };
  const api = port.owner;
  if (row.stopped === true) return api.enquire(ctx, { kind: "text", text: "STOP" });
  if (row.stopped !== false || row.human !== false || row.consent !== true) return api.pause(ctx);
  const { nextOrderStep } = await import("../src/lib/whatsapp-order.ts");
  if (
    row.order?.site !== "cafe1" ||
    row.order.audience !== "public" ||
    row.order.mode !== "pickup" ||
    nextOrderStep(row.order) === "review"
  )
    return api.pause(ctx);
  const allowed = ["menu", "order", "payment", "support"];
  if (!allowed.includes(row.intent)) return api.pause(ctx);
  const prompts = {
    menu: "view menu",
    order: "order pickup",
    payment: "payment link",
    course: "admissions courses",
    booking: "book a trial",
    vehicle: "vehicle fault",
    callback: "call me back",
    support: "support",
  };
  return api.enquire(ctx, { kind: "text", text: prompts[row.intent] });
}
