import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/hubrise/orders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { hubriseReceipt } = await import("@/lib/hubrise-receipt.server");
        return hubriseReceipt(
          request,
          process.env.CAFE1_HUBRISE_CLIENT_SECRET ?? "",
          process.env.CAFE1_HUBRISE_LOCATION_ID ?? "",
          async (event) => {
            const { supabaseAdmin } =
              await import("@/integrations/supabase/client.server");
            const { callOperationsRpc } = await import("@/lib/ops-rpc");
            await callOperationsRpc(supabaseAdmin, "cafe1_queue_hubrise", {
              _location: event.location_id,
              _event: event.id,
              _order: event.order_id,
              _kind: event.event_type,
              _at: event.created_at,
            });
          },
        );
      },
    },
  },
});
