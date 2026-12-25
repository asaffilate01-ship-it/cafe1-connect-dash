import {
  createSumUpCheckout,
  getSumUpCheckout,
  type SumUpCheckout,
} from "./sumup.server";

export type CardApproval = {
  order: string;
  setup: string;
  customer: string;
  expires: string;
};
type RecordCheckout = (id: string, transaction?: string) => Promise<boolean>;

// Called only for an already consumed, single-use authorisation. On a timeout
// keep the original order and reference on hold for reconciliation. Never retry a PUT.
export async function settleApprovedCard(
  card: CardApproval,
  excess: number,
  record: RecordCheckout,
) {
  const key = process.env.SUMUP_API_KEY;
  const merchant = process.env.SUMUP_MERCHANT_CODE;
  if (
    process.env.CAFE1_JURY_SAVED_CARD_ENABLED !== "true" ||
    !key ||
    !merchant ||
    !(Date.parse(card.expires) > Date.now()) ||
    !Number.isSafeInteger(excess) ||
    excess < 1
  )
    return false;
  const setup = (await getSumUpCheckout(card.setup)) as SumUpCheckout & {
    purpose?: string;
    customer_id?: string;
    merchant_code?: string;
    payment_instrument?: { token?: string };
  };
  const token = setup.payment_instrument?.token;
  if (
    !token ||
    setup.id !== card.setup ||
    setup.status !== "PAID" ||
    setup.currency !== "GBP" ||
    setup.purpose !== "SETUP_RECURRING_PAYMENT" ||
    setup.customer_id !== card.customer ||
    setup.merchant_code !== merchant
  )
    return false;
  const reference = "JURY-" + card.order;
  const matches = (c: SumUpCheckout) =>
    c.currency === "GBP" &&
    Math.round(Number(c.amount) * 100) === excess &&
    c.checkout_reference === reference;
  const checkout = await createSumUpCheckout({
    reference,
    amount_cents: excess,
    description: "Café 1 balance",
  });
  if (
    !checkout.id ||
    checkout.status !== "PENDING" ||
    !matches(checkout) ||
    !(await record(checkout.id)) ||
    !(Date.parse(card.expires) > Date.now())
  )
    return false;
  const result = await fetch(
    "https://api.sumup.com/v0.1/checkouts/" + encodeURIComponent(checkout.id),
    {
      method: "PUT",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        payment_type: "card",
        token,
        customer_id: card.customer,
        credentials_on_file: { initiator: "merchant" },
      }),
    },
  );
  if (!result.ok) return false;
  const verified = await getSumUpCheckout(checkout.id);
  return (
    verified.id === checkout.id &&
    matches(verified) &&
    verified.status === "PAID" &&
    !!verified.transaction_id &&
    (await record(checkout.id, verified.transaction_id))
  );
}
