import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callOperationsRpc } from "./ops-rpc";
export const reconcileMealDeck = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        _site: z.string().uuid(),
        _from: z.string().date(),
        _to: z.string().date(),
      })
      .parse(v),
  )
  .handler(({ data, context }) =>
    callOperationsRpc<{ matched: number; review: number; pence: number }>(
      context.supabase,
      "cafe1_mealdeck_reconciliation",
      data,
    ),
  );
