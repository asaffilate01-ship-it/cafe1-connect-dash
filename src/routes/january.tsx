import { createFileRoute, notFound } from "@tanstack/react-router";
import { januaryPreviewHost } from "@/lib/january-host";
import { January } from "@/components/january";
export const Route = createFileRoute("/january")({
  ssr: false,
  beforeLoad: () => {
    if (
      typeof window !== "undefined" &&
      !januaryPreviewHost(window.location.hostname)
    )
      throw notFound();
  },
  head: () => ({
    meta: [
      { title: "January preview | Café 1 St Albans" },
      { name: "robots", content: "noindex,nofollow,noarchive" },
    ],
  }),
  component: January,
});
