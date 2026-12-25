import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { loadPublicMenu } from "@/lib/public-menu";
import { availableSections, sections } from "@/lib/menu-sections";
import { CafePrint } from "./cafe-print";

export function CafeRanges() {
  const { data, isLoading } = useQuery({
    queryKey: ["menu"],
    queryFn: loadPublicMenu,
    staleTime: 60000,
  });
  const categories = availableSections(data?.items ?? []);
  return (
    <section className="front-width front-board" aria-labelledby="cafe-ranges">
      <div>
        <h2 id="cafe-ranges">Explore the menu</h2>
        <Link to="/menu">
          See all dishes <ArrowRight size={18} />
        </Link>
      </div>
      {isLoading && <p role="status">Checking the menu…</p>}
      {categories.length > 0 && (
        <nav aria-label="Choose a category">
          {categories.map((category) => (
            <Link key={category} to="/menu" search={{ category }}>
              <CafePrint section={category} />
              <span>{sections[category]}</span>
            </Link>
          ))}
        </nav>
      )}
      {!isLoading && !categories.length && (
        <p>Call the café to check today’s selection.</p>
      )}
    </section>
  );
}
