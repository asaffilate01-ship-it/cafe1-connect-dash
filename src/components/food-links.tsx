import { Tag } from "lucide-react";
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
      className="my-4 grid grid-cols-2 gap-1 rounded-2xl border border-border bg-card p-1 sm:grid-cols-4"
    >
      {choices.map((category) => (
        <Link
          key={category}
          to="/menu"
          search={{ category }}
          className="flex min-h-12 items-center justify-center gap-1 rounded-xl p-1 text-center text-xs font-semibold [overflow-wrap:anywhere] hover:bg-primary-soft sm:flex-col lg:flex-row lg:gap-2 lg:text-sm"
        >
          <span className="size-8 shrink-0 sm:size-10">
            <CafePrint section={category} />
          </span>
          {sections[category]}
        </Link>
      ))}
      <Link
        to="/menu"
        search={{ offers: true }}
        className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary-soft text-sm font-bold text-primary hover:underline sm:flex-col lg:flex-row"
      >
        <Tag size={19} aria-hidden /> Offers
      </Link>
    </nav>
  );
}
