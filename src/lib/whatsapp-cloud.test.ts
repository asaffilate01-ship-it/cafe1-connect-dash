import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { handleWhatsAppWebhook, parseWhatsAppInbound } from "./whatsapp-cloud.server";
const config = { enabled: true, appSecret: "test-app-secret", verifyToken: "a".repeat(32), wabaId: "123", phoneId: "456" };
const url = "https://cafe1stalbans.co.uk/api/public/whatsapp/webhook";
const payload = { object: "whatsapp_business_account", entry: [{ id: "123", changes: [{ field: "messages", value: { metadata: { phone_number_id: "456" }, messages: [{ id: "wamid.fixture", from: "447700900123", type: "text", text: { body: "Menu please" } }] } }] }] };
function signed(value: unknown = payload, signature?: string) {
  const body = JSON.stringify(value);
  return new Request(url, { method: "POST", body, headers: { "x-hub-signature-256": signature ?? "sha256=" + createHmac("sha256", config.appSecret).update(body).digest("hex") } });
}

describe("WhatsApp Cloud API guarded ingress", () => {
  it("fails closed when disabled", async () => {
    const save = vi.fn();
    expect((await handleWhatsAppWebhook(signed(), { ...config, enabled: false }, save)).status).toBe(503);
    expect(save).not.toHaveBeenCalled();
  });
  it("echoes Meta verification only with the correct token", async () => {
    const save = vi.fn();
    const request = new Request(url + "?hub.mode=subscribe&hub.verify_token=" + config.verifyToken + "&hub.challenge=12345");
    expect(await (await handleWhatsAppWebhook(request, config, save)).text()).toBe("12345");
    expect((await handleWhatsAppWebhook(new Request(url + "?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=123"), config, save)).status).toBe(403);
  });
  it("rejects tampered requests and does not persist", async () => {
    const save = vi.fn();
    expect((await handleWhatsAppWebhook(signed(payload, "sha256=" + "0".repeat(64)), config, save)).status).toBe(401);
    expect(save).not.toHaveBeenCalled();
  });
  it("only accepts matching account and phone", () => {
    expect(parseWhatsAppInbound(payload, "other", config.phoneId)).toEqual([]);
    expect(parseWhatsAppInbound(payload, config.wabaId, "other")).toEqual([]);
    expect(parseWhatsAppInbound(payload, config.wabaId, config.phoneId)).toHaveLength(1);
  });
  it("deduplicates events in one payload", () => {
    const duplicate = { ...payload, entry: [...payload.entry, ...payload.entry] };
    expect(parseWhatsAppInbound(duplicate, config.wabaId, config.phoneId)).toHaveLength(1);
  });
  it("acknowledges after persistence and requests retry on storage failure", async () => {
    const save = vi.fn(async () => {});
    expect((await handleWhatsAppWebhook(signed(), config, save)).status).toBe(200);
    expect(save).toHaveBeenCalledOnce();
    expect((await handleWhatsAppWebhook(signed(), config, async () => { throw new Error("down"); })).status).toBe(503);
  });
  it("rejects oversized bodies", async () => {
    expect((await handleWhatsAppWebhook(signed({ text: "x".repeat(140 * 1024) }), config, vi.fn())).status).toBe(413);
  });
});
