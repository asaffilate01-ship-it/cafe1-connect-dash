import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callOperationsRpc } from "./ops-rpc";
export const juryOperators = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) =>
    callOperationsRpc<{ id: string; name: string; until: string | null }[]>(
      context.supabase,
      "cafe1_jury_operators",
    ),
  );
export const designateOperator = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({ id: z.string().uuid(), until: z.string().date().nullable() })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    await callOperationsRpc(context.supabase, "cafe1_designate_jury_operator", {
      _staff: data.id,
      _until: data.until,
    });
    return true;
  });
