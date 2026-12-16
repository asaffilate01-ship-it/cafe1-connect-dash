import { createFileRoute } from "@tanstack/react-router";
import { JudicialMenu } from "@/components/judicial-menu";
export const Route = createFileRoute("/judges-menu")({
  head: () => ({
    meta: [
      { title: "Judges’ Room orders | Café 1 St Albans" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: JudicialMenu,
});
