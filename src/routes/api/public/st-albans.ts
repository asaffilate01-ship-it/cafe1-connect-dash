import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/st-albans")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { kitchen } = await import("@/lib/st-albans-kitchen.server");
        return kitchen(request);
      },
    },
  },
});
