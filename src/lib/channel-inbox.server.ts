import { createHmac, timingSafeEqual } from "node:crypto";
import {kitchenSnapshot} from "./market-kitchen";
import { z } from "zod";
const identifier = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);
const snapshot = z.object({
  id: identifier,
  location_id: identifier,
  channel: z.string().nullish(),
  created_by: z.string().min(1).max(150),
  status: z.string().regex(/^[a-z_]{1,40}$/),
  total: z.string().regex(/^\d{1,6}\.\d{2} GBP$/),
  items: z
    .array(
      z.object({
        deleted: z.boolean().optional(),
        sku_ref: z.string().nullish(),
        quantity: z.string().max(20),
        options: z.array(z.unknown()).optional(),
      }),
    )
    .max(300),
});
export async function hubriseSummary(location: string, order: string, token: string, send = fetch) {
  if (!token || !identifier.safeParse(location).success || !identifier.safeParse(order).success)
    throw Error("Invalid connection");
  const res = await send("https://api.hubrise.com/v1/locations/" + location + "/orders/" + order, {
    headers: { "X-Access-Token": token },
    redirect: "error",
    signal: AbortSignal.timeout(4500),
  });
  if (!res.ok) throw Error("Order unavailable");
  const raw = await res.json();
  const x = snapshot.parse(raw);
  if (x.id !== order || x.location_id !== location) throw Error("Order mismatch");
  const lines = x.items.filter((i) => !i.deleted);
  const source = (x.channel || x.created_by).toLowerCase().replace(/[^a-z]/g, "");
  const provider =
    ["justeatflytbridge","justeattakeawaybridge"].includes(source) ? "justeat" :
    ["ubereats", "deliveroo", "justeat"].find((k) => source === k || source === k + "bridge") ??
    "unknown";
  return {
    kitchen:kitchenSnapshot(raw,provider,x.status),
    provider,
    status: x.status,
    total: x.total,
    lines: lines.length,
    needsMapping: lines.some(
      (i) => !i.sku_ref || !!i.options?.length || !/^\d+(\.0+)?$/.test(i.quantity),
    ),
  };
}
export function chatReply(site: "cafe1" | "mealdeck", input: string) {
  const cmd = input.trim().toLowerCase();
  if (["jury", "juror", "judge", "judges", "tab"].includes(cmd)) {
    const url = ["jury", "juror"].includes(cmd) ? "jury-menu" : "judges";
    return (
      "Use the private Café 1 page. Never send your ID, PIN, tab code or case details in chat. https://cafe1stalbans.co.uk/" +
      url
    );
  }
  if (["menu", "delivery", "pickup", "collection", "dine in", "dine-in"].includes(cmd)) {
    if (site === "mealdeck" && cmd.startsWith("dine"))
      return "For dine-in, use Café 1 at https://cafe1stalbans.co.uk/menu";
    return site === "mealdeck"
      ? "Choose delivery or pickup on the St Albans page. Check availability, prices and payment there. https://mealdeck.co.uk/st-albans"
      : "Choose how to get your meal, add your items and check any extras and fees before payment. https://cafe1stalbans.co.uk/menu";
  }
  return site === "mealdeck"
    ? "MealDeck St Albans · Reply DELIVERY or PICKUP."
    : "Café 1 · Reply DELIVERY, PICKUP or DINE IN. For court orders reply JURY or JUDGE. Keep your codes private.";
}
type Reserve = (hash: string) => Promise<boolean>;
export async function whatsapp(
  request: Request,
  env: Record<string, string | undefined>,
  reserve: Reserve,
  send = fetch,
  menu?: (site: "cafe1" | "mealdeck", input: string) => Promise<string | null>,
) {
  const key = env.CAFE1_META_SECRET,
    verify = env.CAFE1_META_VERIFY,
    token = env.CAFE1_META_TOKEN,
    version = env.CAFE1_META_VERSION;
  if (!key || !verify || !version || !/^v\d+\.\d+$/.test(version) || !token)
    return new Response(null, { status: 503 });
  if (request.method === "GET") {
    const p = new URL(request.url).searchParams;
    return p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === verify
      ? new Response(p.get("hub.challenge"), {
          headers: { "Content-Type": "text/plain" },
        })
      : new Response(null, { status: 403 });
  }
  const sig = request.headers.get("X-Hub-Signature-256") ?? "";
  if (!/^sha256=[a-f0-9]{64}$/.test(sig) || !request.body)
    return new Response(null, { status: 401 });
  const reader = request.body.getReader(),
    parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > 256000) {
      await reader.cancel();
      return new Response(null, { status: 413 });
    }
    parts.push(value);
  }
  const raw = Buffer.concat(parts);
  if (
    !timingSafeEqual(
      createHmac("sha256", key).update(raw).digest(),
      Buffer.from(sig.slice(7), "hex"),
    )
  )
    return new Response(null, { status: 401 });
  try {
    const payload = JSON.parse(raw.toString());
    if (payload.object !== "whatsapp_business_account") return new Response(null, { status: 422 });
    for (const e of payload.entry)
      for (const c of e.changes) {
        if (c.field !== "messages") continue;
        const phone = c.value.metadata?.phone_number_id;
        if (!phone || !/^\d+$/.test(phone) || env.CAFE1_META_PHONE === env.MEALDECK_STA_META_PHONE)
          continue;
        const site =
          phone === env.CAFE1_META_PHONE
            ? "cafe1"
            : phone === env.MEALDECK_STA_META_PHONE
              ? "mealdeck"
              : null;
        if (!site) continue;
        for (const msg of c.value.messages ?? []) {
          if (
            msg.type !== "text" ||
            !msg.id ||
            !/^\d{7,16}$/.test(msg.from) ||
            typeof msg.text?.body !== "string"
          )
            continue;
          const age = Date.now() / 1000 - Number(msg.timestamp);
          if (!Number.isFinite(age) || age < -60 || age > 900) continue;
          const hash = createHmac("sha256", key)
            .update(phone + "." + msg.id)
            .digest("hex");
          if (!(await reserve(hash))) continue;
          const responseText = menu ? await menu(site, msg.text.body).catch(() => null) : null;
          const res = await send(
            "https://graph.facebook.com/" + version + "/" + phone + "/messages",
            {
              method: "POST",
              headers: {
                Authorization: "Bearer " + token,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                messaging_product: "whatsapp",
                to: msg.from,
                type: "text",
                text: {
                  body: responseText ?? chatReply(site, msg.text.body),
                  preview_url: false,
                },
              }),
              redirect: "error",
              signal: AbortSignal.timeout(5000),
            },
          );
          if (!res.ok) throw Error("Review outbound message");
        }
      }
    return new Response(null, { status: 200 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
