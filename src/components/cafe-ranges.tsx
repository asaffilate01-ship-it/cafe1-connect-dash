import { useState } from "react";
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
  const [expanded,setExpanded] = useState(false);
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
        <nav id="front-categories" aria-label="Choose a category">
          {(expanded ? categories : categories.slice(0,6)).map((category) => (
            <Link key={category} to="/menu" search={{ category }}>
              <CafePrint section={category} />
              <span>{sections[category]}</span>
            </Link>
          ))}
        </nav>
      )}
      {categories.length>6 && <button className="mt-3 min-h-11 w-full rounded-xl border border-current font-semibold"
        aria-expanded={expanded} aria-controls="front-categories" onClick={()=>{
          if(expanded) document.getElementById("cafe-ranges")?.scrollIntoView();
          setExpanded(!expanded);
        }}>{expanded?"Show fewer categories":"Browse all "+categories.length+" categories"}</button>}
      {!isLoading && !categories.length && (
        <p>Call the café to check today’s selection.</p>
      )}
    </section>
  );
}
