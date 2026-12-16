import { createFileRoute } from "@tanstack/react-router";
async function handle({ request }: { request: Request }) {
  const { whatsapp } = await import("@/lib/channel-inbox.server");
  const { chatMenu } = await import("@/lib/chat-menu.server");
  return whatsapp(
    request,
    process.env,
    async (hash) => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { callOperationsRpc } = await import("@/lib/ops-rpc");
      return callOperationsRpc<boolean>(supabaseAdmin, "cafe1_reserve_chat", {
        _hash: hash,
      });
    },
    fetch,
    chatMenu,
  );
}
export const Route = createFileRoute("/api/public/st-albans-chat")({
  server: { handlers: { GET: handle, POST: handle } },
});
