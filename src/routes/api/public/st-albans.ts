import { createFileRoute } from "@tanstack/react-router";
import { serviceWindow } from "@/lib/st-albans";
export const Route = createFileRoute("/api/public/st-albans")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { validEntry, entryCookie } =
          await import("@/lib/st-albans-entry.server");
        const entry = new URL(request.url).searchParams.get("entry") ?? "";
        const headers = new Headers({
          "Cache-Control": "private, no-store",
          "Referrer-Policy": "no-referrer",
        });
        if (
          !serviceWindow(new Date()) ||
          !validEntry(entry, process.env.ST_ALBANS_HANDOFF_KEY ?? "")
        )
          return new Response(
            "St Albans ordering is unavailable. Please return to MealDeck and try again during opening hours.",
            { status: 403, headers },
          );
        headers.set("Location", "/menu");
        headers.set(
          "Set-Cookie",
          entryCookie +
            "=" +
            entry +
            "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=1800",
        );
        return new Response(null, { status: 303, headers });
      },
    },
  },
});
