import { z } from "zod";
const text = z.string().trim().min(1).max(160);
const line = z.object({
  product_name: text,
  sku_name: text.nullish(),
  sku_ref: text.nullish(),
  quantity: z.string().regex(/^[1-9]\d?(\.0+)?$/),
  customer_notes: z.string().max(500).nullish(),
  options: z
    .array(
      z.object({
        name: text,
        quantity: z.number().int().positive().max(99),
        deleted: z.boolean().optional(),
      }),
    )
    .max(40)
    .default([]),
});
const details = z.object({
  service_type: z.enum(["delivery", "collection", "eat_in"]),
  ref: text.nullish(),
  expected_time: z.string().datetime({ offset: true }).nullish(),
  asap: z.boolean(),
  customer_notes: z.string().max(500).nullish(),
  seller_notes: z.string().max(500).nullish(),
  items: z.array(z.unknown()).max(100),
});
export function kitchenSnapshot(
  raw: unknown,
  provider: string,
  status: string,
) {
  const rejected = { state: "hold", provider, status };
  const result = details.safeParse(raw);
  if (
    !result.success ||
    !["ubereats", "justeat", "deliveroo"].includes(provider) ||
    status !== "accepted"
  )
    return rejected;
  const d = result.data;
  if (!d.asap && !d.expected_time) return rejected;
  const items = [];
  for (const value of d.items) {
    if (
      value &&
      typeof value === "object" &&
      "deleted" in value &&
      value.deleted === true
    )
      continue;
    const parsed = line.safeParse(value);
    if (!parsed.success) return rejected;
    const i = parsed.data;
    items.push({
      name: [i.product_name, i.sku_name].filter(Boolean).join(" · "),
      sku: i.sku_ref ?? null,
      qty: Number(i.quantity),
      notes: i.customer_notes,
      options: i.options
        .filter((x) => !x.deleted)
        .map((x) => x.quantity + " × " + x.name),
    });
  }
  return items.length
    ? {
        state: "review",
        provider,
        status,
        service: d.service_type,
        ref: d.ref,
        due: d.asap ? null : d.expected_time,
        notes: [d.customer_notes, d.seller_notes].filter(Boolean).join(" · "),
        items,
      }
    : rejected;
}
