import { createHmac } from "node:crypto";
import { it, expect } from "vitest";
import { hubriseReceipt } from "./hubrise-receipt.server";
it("only acknowledges authenticated location receipts after storage", async () => {
  const body = JSON.stringify({
    id: "event1",
    resource_type: "order",
    order_id: "x",
    event_type: "update",
    location_id: "abc",
    created_at: "2027-01-04T11:00:00Z",
    new_state: { phone: "private" },
  });
  const request = (change = "") =>
    new Request("https://example.test", {
      method: "POST",
      body: body + change,
      headers: {
        "X-HubRise-Hmac-SHA256": createHmac("sha256", "test")
          .update(body)
          .digest("hex"),
      },
    });
  const store = async (event: unknown) => {
    expect(JSON.stringify(event)).not.toContain("private");
  };
  expect((await hubriseReceipt(request(), "test", "abc", store)).status).toBe(
    204,
  );
  expect(
    (await hubriseReceipt(request(" "), "test", "abc", store)).status,
  ).toBe(401);
  expect((await hubriseReceipt(request(), "test", "xyz", store)).status).toBe(
    403,
  );
  expect(
    (
      await hubriseReceipt(request(), "test", "abc", async () => {
        throw Error();
      })
    ).status,
  ).toBe(503);
});
