import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { LayoutGrid, Search, X } from "lucide-react";
import { Sheet, SheetTrigger, SheetContent, SheetTitle, SheetDescription } from "./ui/sheet";
import { CafePrint } from "./cafe-print";
import { matchesMenuQuery } from "@/lib/menu-discovery";
import { sections, type Section } from "@/lib/menu-sections";

export function CategoryFinder({
  available,
  select,
  current,
  deals,
  hasDeals,
}: {
  available: Section[];
  select: () => void;
  current?: Section;
  deals?: boolean;
  hasDeals: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const matches = available.filter((id) => matchesMenuQuery({ name: sections[id] }, term));

  function choose() {
    setOpen(false);
    select();
  }
  return (
    <Sheet
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (value) setTerm("");
      }}
    >
      <SheetTrigger className="c1-browse" aria-label="All categories">
        <LayoutGrid size={17} aria-hidden /> Categories
      </SheetTrigger>
      <SheetContent
        side="left"
        className="c1-panel c1-finder"
        onOpenAutoFocus={(event) => {
          if (window.matchMedia("(pointer: coarse)").matches) {
            event.preventDefault();
            document.getElementById("category-title")?.focus();
          }
        }}
      >
        <div className="c1-finder-head">
          <SheetTitle className="font-display text-2xl">
            <span id="category-title" tabIndex={-1}>
              Categories
            </span>
          </SheetTitle>
          <SheetDescription className="sr-only">
            Choose a section of the Café 1 menu.
          </SheetDescription>
          <div className="c1-find">
            <Search size={17} aria-hidden />
            <input
              aria-label="Find a category"
              placeholder="Find a category"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
            {term && (
              <button aria-label="Clear category search" onClick={() => setTerm("")}>
                <X size={16} />
              </button>
            )}
          </div>
        </div>
        <nav className="c1-index c1-finder-grid" aria-label="Choose a category">
          {!term && (
            <Link
              to="/menu"
              search={{}}
              activeOptions={{ exact: true }}
              onClick={choose}
              aria-current={!current && !deals ? "page" : undefined}
              resetScroll={false}
            >
              All dishes
            </Link>
          )}
          {!term && hasDeals && (
            <Link
              to="/menu"
              search={{ deals: true }}
              onClick={choose}
              aria-current={deals ? "page" : undefined}
              resetScroll={false}
            >
              Meals up to £6
            </Link>
          )}
          {matches.map((id) => (
            <Link
              key={id}
              to="/menu"
              search={{ category: id }}
              onClick={choose}
              aria-current={current === id ? "page" : undefined}
              resetScroll={false}
            >
              <CafePrint section={id} />
              <span>{sections[id]}</span>
            </Link>
          ))}
          {!matches.length && <p role="status">No matching category. Try a shorter name.</p>}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
