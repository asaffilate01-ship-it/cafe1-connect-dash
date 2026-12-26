import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { ST_ALBANS_SITE } from "./public-dish";
import { ukPostcode, type PartnerOption } from "./partner-coverage";

export type DeliveryResult = {
  ok: boolean;
  postcode: string;
  message: string;
  distance_m?: number;
  partners?: PartnerOption[];
};

export const checkDeliveryPostcode = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ postcode: z.string().max(20) }).parse(d))
  .handler(async ({ data }): Promise<DeliveryResult> => {
    const postcode = ukPostcode(data.postcode);
    if (!postcode)
      return { ok: false, postcode, message: "Enter a full UK postcode, for example AL1 3JU." };
    const supabase = createClient<Database>(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data: settings, error } = await supabase
      .from("business_settings")
      .select(
        "delivery_origin_postcode,delivery_radius_m,delivery_open_time,delivery_close_time,deliveroo_url,justeat_url,uber_direct_enabled,uber_direct_max_radius_m",
      )
      .eq("site_id", ST_ALBANS_SITE)
      .maybeSingle();
    if (error || !settings)
      return {
        ok: false,
        postcode,
        message: "We can’t check delivery right now. Try again or choose collection or dine in.",
      };
    const { checkDeliveryArea } = await import("./delivery.server");
    const area = await checkDeliveryArea(postcode, settings);
    if (area.ok)
      return {
        ok: true,
        postcode,
        distance_m: area.distance_m,
        message: postcode + " is in our delivery area.",
      };
    if (area.distance_m === undefined) return { ok: false, postcode, message: area.reason };
    const { outsideOptions } = await import("./partner-coverage.server");
    return {
      ok: false,
      postcode,
      message: postcode + " is outside our direct delivery area.",
      partners: await outsideOptions(postcode, settings),
    };
  });
