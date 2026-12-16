import { createFileRoute, notFound } from "@tanstack/react-router";
import { januaryPreviewHost } from "@/lib/january-host";
import { Home } from "@/components/cafe-home";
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
  validateSearch: (s: Record<string, unknown>): { demo?: string } => ({
    demo: s.demo === "order" ? "order" : undefined,
  }),
  component: Preview,
});

function Preview() {
  const demo = Route.useSearch().demo;
  return (
    <>
      <div className="bg-stone-900 px-3 py-2 text-center text-sm text-white">
        <a
          className="inline-block py-2 underline underline-offset-4"
          href={demo ? "/january" : "/january?demo=order"}
        >
          {demo
            ? "Back to the Café 1 website"
            : "Preview a sample order without paying →"}
        </a>
      </div>
      {demo ? <January /> : <Home />}
    </>
  );
}
