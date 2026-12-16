import { approvedJuryRoom } from "./juror";
// Input must be loaded from a server conversation, never trusted from a chat message.
export type Conversation = {
  site: "cafe1" | "mealdeck";
  audience: "public" | "judge" | "juror";
  mode?: "delivery" | "pickup" | "dine_in";
  identityVerified: boolean;
  approvedRoom?: string;
  basketVersion?: string;
  confirmedVersion?: string;
  extrasReviewed: boolean;
  paymentLink?: string;
  amountDue: number;
  settled: boolean;
  orderId?: string;
};
export function nextOrderStep(c: Conversation) {
  if (c.site === "mealdeck" && c.audience !== "public")
    return "open-cafe1-securely";
  if (c.audience !== "public" && !c.identityVerified) return "secure-portal";
  if (c.audience === "judge" && c.approvedRoom !== "Judges room")
    return "judges-room-only";
  if (c.audience === "juror" && !approvedJuryRoom(c.approvedRoom))
    return "usher-approved-handover";
  if (c.audience !== "public" && c.mode !== "delivery")
    return "internal-delivery";
  if (!c.mode || (c.mode === "dine_in" && c.site !== "cafe1"))
    return c.site === "cafe1" ? "delivery-pickup-dine-in" : "delivery-pickup";
  if (!c.basketVersion)
    return c.audience === "juror" ? "jury-menu" : "priced-menu";
  if (!c.extrasReviewed) return "modifiers-and-allergens";
  if (!Number.isSafeInteger(c.amountDue) || c.amountDue < 0) return "review";
  if (c.confirmedVersion !== c.basketVersion)
    return "confirm-items-fees-and-total";
  if (!c.orderId) return "reserve-order-once";
  if (c.settled) return "track-existing-order";
  if (c.audience === "judge" || !c.amountDue) return "await-tab-or-voucher";
  return c.paymentLink ? "show-payment-link-and-qr" : "create-hosted-checkout";
}
