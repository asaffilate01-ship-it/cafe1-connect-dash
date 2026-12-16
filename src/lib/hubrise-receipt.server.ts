import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const schema = z.object({
  id,
  resource_type: z.literal("order"),
  event_type: z.enum(["create", "update"]),
  order_id: id,
  location_id: id,
  created_at: z.string().datetime({ offset: true }),
});
export async function hubriseReceipt(
  request: Request,
  secret: string,
  location: string,
  store: (event: z.infer<typeof schema>) => Promise<void>,
) {
  if (!secret || !location) return new Response(null, { status: 503 });
  const signature = request.headers.get("X-HubRise-Hmac-SHA256") ?? "";
  if (!/^[0-9a-f]{64}$/i.test(signature) || !request.body)
    return new Response(null, { status: 401 });
  const reader = request.body.getReader(),
    parts: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 512000) {
      await reader.cancel();
      return new Response(null, { status: 413 });
    }
    parts.push(value);
  }
  const raw = Buffer.concat(parts);
  if (
    !timingSafeEqual(
      createHmac("sha256", secret).update(raw).digest(),
      Buffer.from(signature, "hex"),
    )
  )
    return new Response(null, { status: 401 });
  let payload: unknown;
  try {
    payload = JSON.parse(raw.toString());
  } catch {
    return new Response(null, { status: 400 });
  }
  const result = schema.safeParse(payload);
  if (!result.success) return new Response(null, { status: 422 });
  if (result.data.location_id !== location)
    return new Response(null, { status: 403 });
  try {
    await store(result.data);
  } catch {
    return new Response(null, { status: 503 });
  }
  return new Response(null, { status: 204 });
}
