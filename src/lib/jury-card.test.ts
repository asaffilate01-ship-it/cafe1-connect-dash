import { afterEach, expect, it, vi } from "vitest";
import { settleApprovedCard } from "./jury-card.server";

const card = {
  order: "test-order",
  setup: "test-setup",
  customer: "test-customer",
  expires: "2099-01-01T00:00:00Z",
};
const setup = {
  id: card.setup,
  purpose: "SETUP_RECURRING_PAYMENT",
  status: "PAID",
  customer_id: card.customer,
  currency: "GBP",
  merchant_code: "demo",
  payment_instrument: { token: "fixture-token" },
};
const checkout = {
  id: "test-transaction",
  currency: "GBP",
  amount: 2.06,
  checkout_reference: "JURY-test-order",
  status: "PENDING",
};
const verified = { ...checkout, status: "PAID", transaction_id: "confirmed" };
function provider(end = verified) {
  const mock = vi
    .fn()
    .mockResolvedValueOnce(Response.json(setup))
    .mockResolvedValueOnce(Response.json(checkout))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json(end));
  vi.stubGlobal("fetch", mock);
  vi.stubEnv("SUMUP_MERCHANT_CODE", "demo");
  vi.stubEnv("SUMUP_API_KEY", "synthetic");
  vi.stubEnv("CAFE1_JURY_SAVED_CARD_ENABLED", "true");
  return mock;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("makes no payment request if disabled, expired or covered", async () => {
  const mock = provider();
  const record = vi.fn();
  for (const excess of [0, -1, 2.5])
    expect(await settleApprovedCard(card, excess, record)).toBe(false);
  expect(
    await settleApprovedCard({ ...card, expires: "2001-01-01" }, 206, record),
  ).toBe(false);
  vi.stubEnv("CAFE1_JURY_SAVED_CARD_ENABLED", "false");
  expect(await settleApprovedCard(card, 206, record)).toBe(false);
  expect(mock).not.toHaveBeenCalled();
});
it("requires the matching customer and checkout reservation before any charge", async () => {
  const mock = provider();
  expect(
    await settleApprovedCard({ ...card, customer: "other" }, 206, vi.fn()),
  ).toBe(false);
  expect(mock).toHaveBeenCalledTimes(1);
  const retry = provider();
  expect(await settleApprovedCard(card, 206, async () => false)).toBe(false);
  expect(retry).toHaveBeenCalledTimes(2);
});
it("sends only the excess, then rechecks the provider before marking paid", async () => {
  const mock = provider();
  const record = vi.fn(async () => true);
  expect(await settleApprovedCard(card, 206, record)).toBe(true);
  expect(JSON.parse(mock.mock.calls[1][1].body).amount).toBe(2.06);
  expect(JSON.parse(mock.mock.calls[2][1].body)).toMatchObject({
    customer_id: card.customer,
    credentials_on_file: { initiator: "merchant" },
  });
  expect(record.mock.calls).toEqual([
    [checkout.id],
    [checkout.id, "confirmed"],
  ]);
});
it.each([
  { currency: "EUR" },
  { amount: 2.05 },
  { status: "PENDING" },
  { transaction_id: "" },
  { checkout_reference: "other" },
])("keeps an unverified response on hold %o", async (patch) => {
  provider({ ...verified, ...patch });
  const record = vi.fn(async () => true);
  expect(await settleApprovedCard(card, 206, record)).toBe(false);
  expect(record).toHaveBeenCalledTimes(1);
});
