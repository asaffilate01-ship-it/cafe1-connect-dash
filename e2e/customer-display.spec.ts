import { expect, test } from "@playwright/test";

test("counter display keeps the order through heartbeats and clears it on a new sale", async ({
  page,
}) => {
  await page.route("**/rest/v1/promo_banners**", (route) => route.fulfill({ json: [] }));
  await page.goto("/display", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => localStorage.getItem("cafe1-customer-display-presence-v2"));
  const send = (message: Record<string, unknown>) =>
    page.evaluate((value) => {
      const channel = new BroadcastChannel("cafe1-customer-display");
      channel.postMessage(value);
      channel.close();
    }, message);
  const order = {
    type: "order",
    lines: [{ id: "fixture", name: "Test panini", price_cents: 525, qty: 2 }],
    fulfilment: "collection",
    subtotal: 1050,
    discount_cents: 50,
    voucher_cents: 800,
    due: 200,
  };
  await send(order);
  await expect(page.getByText("Test panini")).toBeVisible();
  await send({ type: "display_presence", at: Date.now() });
  await expect(page.getByText("2 items", { exact: true })).toBeVisible();
  await expect(page.getByText("−£8.00", { exact: true })).toBeVisible();
  await expect(page.getByText("−£0.50", { exact: true })).toBeVisible();
  await expect(page.getByText("£2.00", { exact: true })).toBeInViewport({ ratio: 1 });
  await send({ type: "paid", order_number: 321, total: 200, method: "split" });
  await expect(page.getByText(/Order #321/)).toBeVisible();
  await expect(page.getByText("Test panini")).toHaveCount(0);
  await send({ ...order, voucher_cents: 0, discount_cents: 0, due: 1050 });
  await expect(page.getByText("£10.50", { exact: true })).toHaveCount(2);
  await expect(page.getByText(/Order #321|Juror voucher/)).toHaveCount(0);
  await send({ type: "idle" });
  await expect(page.getByText("Test panini")).toHaveCount(0);
});
