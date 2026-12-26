import { useState } from "react";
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
const product = "epos";
const phases = [
  "menu",
  "review",
  "duplicate-blocked",
  "checkout-preview",
  "receipt-check",
  "opt-out",
];
const origin = "https://omniqora.itechlounge.co.uk";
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
export function OmniqoraWhatsApp() {
  const [result, set] = useState<"idle" | "busy" | "passed" | "failed">("idle");
  async function run() {
    set("busy");
    try {
      await checkPilot();
      set("passed");
    } catch {
      set("failed");
    }
  }
  return (
    <details
      style={{
        border: "1px solid currentColor",
        borderRadius: 14,
        padding: "0.85rem 1rem",
        marginBlock: "1rem",
        minWidth: 0,
        overflowWrap: "anywhere",
      }}
    >
      <summary style={{ fontWeight: 650, cursor: "pointer", lineHeight: 1.7 }}>
        Omniqora · WhatsApp test mode
      </summary>
      <p style={{ marginBlock: 12, fontSize: "1rem" }}>
        Public St Albans collection and secure checkout only. Keep court orders in the restricted
        portal.
      </p>
      <p style={{ fontSize: "0.9rem" }}>
        Synthetic checks only. No customer data, messages, calls, bookings or charges.
      </p>
      <div
        style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", marginTop: 12 }}
      >
        <button
          type="button"
          style={{
            border: "1px solid currentColor",
            minHeight: 44,
            padding: "8px 14px",
            borderRadius: 10,
            cursor: "pointer",
            fontWeight: 600,
          }}
          disabled={result === "busy"}
          onClick={run}
        >
          {result === "busy" ? "Checking…" : "Run connection test"}
        </button>
        <a
          href={origin + "/app/whatsapp?pilot=" + product}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            textDecoration: "underline",
            minHeight: 44,
            display: "inline-flex",
            alignItems: "center",
          }}
        >
          Open Omniqora hub
        </a>
      </div>
      <div role="status">
        {result === "passed"
          ? "Test passed · " + phases.join(" · ").replaceAll("-", " ")
          : result === "failed"
            ? "Test unavailable or response did not match. Check the Omniqora deployment and retry. Live activation is pending."
            : ""}
      </div>
    </details>
  );
}
