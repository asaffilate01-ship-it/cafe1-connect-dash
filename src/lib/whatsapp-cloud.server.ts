import { createHmac, timingSafeEqual } from "node:crypto";
import { readUberWebhookBytes, UberWebhookTooLarge } from "./uber-webhook-security";

export type WhatsAppInbound = {
  message_id: string;
  phone_number_id: string;
  sender: string;
  message_type: string;
  content: string | null;
};

type Config = {
  enabled: boolean;
  appSecret: string;
  verifyToken: string;
  wabaId: string;
  phoneId: string;
};
type Persist = (events: WhatsAppInbound[]) => Promise<void>;

function equal(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function verifyWhatsAppSignature(bytes: Uint8Array, header: string | null, secret: string): boolean {
  if (!secret || !header || !/^sha256=[a-f0-9]{64}$/i.test(header)) return false;
  const expected = createHmac("sha256", secret).update(bytes).digest("hex");
  return equal(header.slice(7).toLowerCase(), expected);
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
function field(value: unknown, max: number): string | null {
  return typeof value === "string" && value.length > 0 && value.length <= max ? value : null;
}

/** Only the configured WABA and phone may create inbox events. No profile,
 * contacts, attachments, address/location or raw webhook body is retained. */
export function parseWhatsAppInbound(payload: unknown, wabaId: string, phoneId: string): WhatsAppInbound[] {
  const root = object(payload);
  if (root.object !== "whatsapp_business_account") return [];
  const result = new Map<string, WhatsAppInbound>();
  for (const rawEntry of array(root.entry)) {
    const entry = object(rawEntry);
    if (entry.id !== wabaId) continue;
    for (const rawChange of array(entry.changes)) {
      const change = object(rawChange);
      const value = object(change.value);
      if (change.field !== "messages" || object(value.metadata).phone_number_id !== phoneId) continue;
      for (const rawMessage of array(value.messages)) {
        const message = object(rawMessage);
        const messageId = field(message.id, 512);
        const sender = field(message.from, 20);
        const kind = field(message.type, 40);
        if (!messageId || !sender || !/^\d{5,20}$/.test(sender) || !kind) continue;
        const interactive = object(message.interactive);
        const choice = object(interactive.button_reply ?? interactive.list_reply);
        const content = kind === "text"
          ? field(object(message.text).body, 2000)
          : kind === "interactive"
            ? field(choice.id, 256)
            : null;
        result.set(messageId, { message_id: messageId, phone_number_id: phoneId, sender, message_type: kind, content });
      }
    }
  }
  return [...result.values()];
}

const reply = (body: string, status: number) =>
  new Response(body, { status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });

/** Accept only after durable persistence. Meta retries temporary failures.
 * Ingest is not ordering: no payments, tickets or outbound messages occur. */
export async function handleWhatsAppWebhook(request: Request, config: Config, persist: Persist): Promise<Response> {
  if (!config.enabled || !config.appSecret || config.verifyToken.length < 32 || !/^\d+$/.test(config.wabaId) || !/^\d+$/.test(config.phoneId)) {
    return reply("not configured", 503);
  }
  if (request.method === "GET") {
    const query = new URL(request.url).searchParams;
    const challenge = query.get("hub.challenge");
    if (query.get("hub.mode") !== "subscribe" || !challenge || challenge.length > 256 ||
      !equal(query.get("hub.verify_token") ?? "", config.verifyToken)) return reply("forbidden", 403);
    return reply(challenge, 200);
  }
  if (request.method !== "POST") return reply("method not allowed", 405);
  try {
    const bytes = await readUberWebhookBytes(request, 128 * 1024);
    if (!verifyWhatsAppSignature(bytes, request.headers.get("x-hub-signature-256"), config.appSecret)) {
      return reply("invalid signature", 401);
    }
    let payload: unknown;
    try { payload = JSON.parse(new TextDecoder().decode(bytes)); }
    catch { return reply("invalid json", 400); }
    const events = parseWhatsAppInbound(payload, config.wabaId, config.phoneId);
    if (events.length) await persist(events);
    return reply("ok", 200);
  } catch (error) {
    if (error instanceof UberWebhookTooLarge) return reply("payload too large", 413);
    // Do not log payloads, phone numbers, credentials or customer messages.
    return reply("temporary error", 503);
  }
}

export async function receiveWhatsAppWebhook(request: Request): Promise<Response> {
  const config = {
    enabled: process.env.WHATSAPP_INGEST_ENABLED === "true",
    appSecret: process.env.WHATSAPP_APP_SECRET ?? "",
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN ?? "",
    wabaId: process.env.WHATSAPP_WABA_ID ?? "",
    phoneId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "",
  };
  return handleWhatsAppWebhook(request, config, async (events) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Narrow adapter for the new migration until generated DB types are refreshed.
    const { data, error } = await (supabaseAdmin as unknown as {
      from: (name: "whatsapp_inbox") => {
        upsert: (rows: WhatsAppInbound[], options: { onConflict: string; ignoreDuplicates: boolean }) =>
          PromiseLike<{ data: unknown; error: unknown }>;
      };
    }).from("whatsapp_inbox").upsert(events, { onConflict: "phone_number_id,message_id", ignoreDuplicates: true });
    void data;
    if (error) throw new Error("WhatsApp inbox unavailable");
  });
}
