import { z } from "zod";
const id = z.string().uuid();
const version = z.string().datetime({ offset: true });
const parts = z.object({ set: id, cup: id, lid: id });
export const change = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("meal"),
    source: id,
    portion: z.string().trim().min(2).max(90),
    version,
    price: z.number().int().min(1).max(600),
    checked: z.literal(true),
  }),
  z.object({ action: z.literal("publish"), id, version, checked: z.literal(true) }),
  z.object({ action: z.literal("withdraw"), id, version }),
  z.object({ action: z.literal("supplies") }),
  z.object({ action: z.literal("asset"), item: id, token: id.nullable(), previous: id.nullable() }),
  z.object({
    action: z.literal("review"),
    location: z.string().min(1).max(160),
    event: z.string().min(1).max(200),
    order: z.string().min(1).max(160),
    decision: z.enum(["tablet", "duplicate", "cancelled"]),
  }),
  parts.extend({
    action: z.literal("pack"),
    hot: z.array(id).min(1).max(500),
    previous: parts.partial(),
    previousHot: z.array(id).max(500),
  }),
]);
export type Change = z.infer<typeof change>;
export type Setup = {
  hot: string[];
  mapping: Partial<Record<"set" | "cup" | "lid", string>>;
  assets: Record<string, string>;
  inbox: {
    location_id: string;
    event_id: string;
    external_order: string;
    event_at: string;
    review_summary: {
      provider: string;
      status: string;
      total: string;
      needsMapping: boolean;
    } | null;
  }[];
  queue: number;
  receipts: number;
  history: { action: string; created_at: string; name: string | null }[];
};
export function pricePence(input: string) {
  if (!/^[0-6](?:\.\d{1,2})?$/.test(input.trim())) return 0;
  const p = Math.round(Number(input) * 100);
  return p <= 600 ? p : 0;
}
export function integrations(env: Record<string, string | undefined>) {
  const configured = (...names: string[]) => names.every((n) => !!env[n]?.trim());
  return [
    [
      "MealDeck orders",
      env.MEALDECK_STA_ENABLED === "true" && (env.ST_ALBANS_KITCHEN_KEY?.length ?? 0) >= 32,
    ],
    [
      "Marketplace receipts",
      configured(
        "CAFE1_HUBRISE_CLIENT_SECRET",
        "CAFE1_HUBRISE_LOCATION_ID",
        "CAFE1_HUBRISE_LOCATION_TOKEN",
      ),
    ],
    [
      "WhatsApp replies",
      configured(
        "CAFE1_META_PHONE",
        "MEALDECK_STA_META_PHONE",
        "CAFE1_META_VERSION",
        "CAFE1_META_TOKEN",
        "CAFE1_META_VERIFY",
        "CAFE1_META_SECRET",
      ) && env.CAFE1_META_PHONE !== env.MEALDECK_STA_META_PHONE,
    ],
  ] as const;
}

export function assetToken(value: string) {
  const raw = value.trim().replace(/^https:\/\/haccora\.co\.uk\/app\/assets\//, "");
  return id.safeParse(raw).success ? raw.toLowerCase() : null;
}
export function assetPage(token: string) {
  const valid = assetToken(token);
  return valid ? "https://haccora.co.uk/app/assets/" + valid : null;
}
