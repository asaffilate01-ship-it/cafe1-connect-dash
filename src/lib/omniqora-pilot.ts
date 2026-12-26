import { nextOrderStep, type Conversation } from "./whatsapp-order";
function localCheck() {
  const sample: Conversation = {
    site: "cafe1",
    audience: "public",
    identityVerified: false,
    mode: "pickup",
    basketVersion: "1",
    extrasReviewed: true,
    amountDue: 600,
    settled: false,
  };
  return (
    nextOrderStep(sample) === "confirm-items-fees-and-total" &&
    nextOrderStep({ ...sample, confirmedVersion: "1", orderId: "fixture" }) ===
      "create-hosted-checkout" &&
    nextOrderStep({ ...sample, audience: "juror" }) === "secure-portal"
  );
}
export const product = "epos";
export const phases = [
  "menu",
  "review",
  "duplicate-blocked",
  "checkout-preview",
  "receipt-check",
  "opt-out",
];
export const origin = "https://omniqora.itechlounge.co.uk";
// No account, message, phone, authentication token or location leaves the site.
export async function checkPilot(transport: typeof fetch = fetch) {
  if (!localCheck()) throw Error("Local contract changed");
  const res = await transport(origin + "/api/integrations/connect/events?wa-test=" + product, {
    method: "GET",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw Error("Service unavailable");
  const data = await res.json();
  if (
    data?.mode !== "synthetic" ||
    data.live !== false ||
    data.product !== product ||
    data.protocol !== "service-v1" ||
    JSON.stringify(data.phases) !== JSON.stringify(phases)
  )
    throw Error("Unexpected reply");
  return phases;
}
