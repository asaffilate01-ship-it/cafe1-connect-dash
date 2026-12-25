import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { loadPublicMenu } from "@/lib/public-menu";
import { availableSections, sections } from "@/lib/menu-sections";

export function CafeRanges() {
  const { data } = useQuery({
    queryKey: ["menu"],
    queryFn: loadPublicMenu,
    staleTime: 60000,
  });
  const categories = availableSections(data?.items ?? []);
  return (
    <section
      className="mx-auto max-w-6xl px-4 py-12"
      aria-labelledby="cafe-ranges"
    >
      <h2
        id="cafe-ranges"
        className="font-display text-3xl font-bold sm:text-4xl"
      >
        Explore the menu
      </h2>
      <div className="mt-6 grid grid-cols-2 gap-x-5 sm:grid-cols-3 lg:grid-cols-4">
        {categories.map((category) => (
          <Link
            key={category}
            to="/menu"
            search={{ category }}
            className="flex min-h-16 items-center justify-between gap-2 border-b py-3 font-semibold hover:text-primary"
          >
            {sections[category]}{" "}
            <ArrowUpRight
              aria-hidden
              className="size-5 shrink-0 text-primary"
            />
          </Link>
        ))}
      </div>
      <Link
        className="mt-5 inline-flex min-h-12 items-center font-semibold text-primary"
        to="/menu"
      >
        See all dishes →
      </Link>
    </section>
  );
}
