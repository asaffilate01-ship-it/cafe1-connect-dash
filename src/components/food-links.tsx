import { Link } from "@tanstack/react-router";
import { CafePrint } from "./cafe-print";
import { sections, type Section } from "@/lib/menu-sections";

const topics: [RegExp, Section][] = [
  [/breakfast|brunch|omelette/i, "breakfast"],
  [/coffee|tea\b|drink|latte/i, "drinks"],
  [/burger/i, "burgers"],
  [/curry|curries/i, "curry"],
  [/pasta/i, "pasta"],
  [/noodle/i, "noodles"],
  [/dessert|sweet|cake/i, "desserts"],
  [/wrap/i, "wraps"],
  [/panini/i, "panini"],
  [/sandwich|lunch/i, "sandwiches"],
];

export function FoodLinks({ topic = "" }: { topic?: string }) {
  const related = topics.filter(([test]) => test.test(topic)).map(([, id]) => id);
  const choices = [...new Set<Section>([...related, "breakfast", "wraps", "drinks"])].slice(0, 3);
  return (
    <nav
      aria-label="Explore the menu"
      className="my-5 rounded-2xl border border-border bg-card px-3 pt-3 pb-2 sm:px-5"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
        <Link
          to="/menu"
          className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary-hover"
        >
          Menu &amp; order →
        </Link>
        <Link
          to="/menu"
          search={{ offers: true }}
          className="inline-flex min-h-11 items-center px-2 text-sm font-bold text-primary hover:underline"
        >
          See offers
        </Link>
      </div>
      <div className="grid grid-cols-3 gap-1 pt-2">
        {choices.map((category) => (
          <Link
            key={category}
            to="/menu"
            search={{ category }}
            className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl p-1 text-center text-xs font-semibold [overflow-wrap:anywhere] hover:bg-primary-soft sm:flex-row sm:gap-3 sm:text-base"
          >
            <span className="size-11 shrink-0">
              <CafePrint section={category} />
            </span>
            {sections[category]}
          </Link>
        ))}
      </div>
    </nav>
  );
}
