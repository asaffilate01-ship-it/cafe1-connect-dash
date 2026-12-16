import { createHmac } from "node:crypto";
import { expect, it } from "vitest";
import { whatsapp, chatReply, hubriseSummary } from "./channel-inbox.server";
import { shiftFlag } from "./shift-check";
import { validEntry } from "./st-albans-entry.server";
it("verifies the kitchen, time and signature", () => {
  const key = "k".repeat(32),
    at = 1799053200000,
    raw = '{"action":"menu"}';
  const signature = createHmac("sha256", key)
    .update("st-albans.v2." + at + "." + raw)
    .digest("hex");
  expect(validEntry(raw, String(at), signature, key, at)).toBe(true);
  expect(validEntry(raw, String(at), signature, key, at + 61000)).toBe(false);
  expect(validEntry(raw + " ", String(at), signature, key, at)).toBe(false);
});
it("reviews clock positions conservatively", () => {
  const cfg = "abc,51,0";
  expect(shiftFlag("abc", cfg, 51.0004, 0, 4, false)).toBe("outside");
  expect(shiftFlag("abc", cfg, 51.0006, 0, 4, true)).toBe("review departure");
  expect(shiftFlag("abc", cfg, 51.0006, 0, 65, true)).toBe("manual");
  expect(shiftFlag("def", cfg, 51, 0, 1, true)).toBe("manual");
});
it("keeps customer details out of marketplace review and checks both ids", async () => {
  const send = async () =>
    Response.json({
      id: "order",
      location_id: "here",
      created_by: "Just Eat Bridge",
      total: "5.00 GBP",
      status: "new",
      customer: { name: "PRIVATE" },
      items: [{ quantity: "1.0", sku_ref: "x", options: [{}] }],
    });
  const s = await hubriseSummary("here", "order", "token", send);
  expect(s.provider).toBe("justeat");
  expect(s.needsMapping).toBe(true);
  expect(JSON.stringify(s)).not.toContain("PRIVATE");
  await expect(hubriseSummary("away", "order", "token", send)).rejects.toThrow(
    "mismatch",
  );
});
it("keeps court credentials off chat", () => {
  expect(chatReply("mealdeck", "123456")).not.toContain("123456");
  expect(chatReply("cafe1", "jury")).toContain("/jury-menu");
  expect(chatReply("cafe1", "judge")).toContain("/judges");
});
it("rejects unsigned chat and reserves a valid message only once", async () => {
  const env = {
    CAFE1_META_SECRET: "secret",
    CAFE1_META_VERIFY: "verify",
    CAFE1_META_VERSION: "v23.0",
    CAFE1_META_TOKEN: "token",
    CAFE1_META_PHONE: "100",
  };
  const body = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          {
            field: "messages",
            value: {
              metadata: { phone_number_id: "100" },
              messages: [
                {
                  id: "test",
                  timestamp: Date.now() / 1000,
                  type: "text",
                  from: "1234567890",
                  text: { body: "menu" },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  const sent = new Set<string>();
  let count = 0;
  const run = (key: string) =>
    whatsapp(
      new Request("https://example.org", {
        method: "POST",
        body,
        headers: {
          "X-Hub-Signature-256":
            "sha256=" + createHmac("sha256", key).update(body).digest("hex"),
        },
      }),
      env,
      async (hash) => {
        if (sent.has(hash)) return false;
        sent.add(hash);
        return true;
      },
      async () => {
        count++;
        return Response.json({});
      },
    );
  expect((await run("wrong")).status).toBe(401);
  expect((await run("secret")).status).toBe(200);
  expect((await run("secret")).status).toBe(200);
  expect(count).toBe(1);
});
