import logo0 from "@/assets/approved-logos/souvano.webp";
import logo1 from "@/assets/approved-logos/paratique.webp";
import logo2 from "@/assets/approved-logos/icova.webp";
import logo3 from "@/assets/approved-logos/tarka-box.webp";
import logo4 from "@/assets/approved-logos/nusara.webp";
import logo5 from "@/assets/approved-logos/pastarivo.webp";
import logo6 from "@/assets/approved-logos/loadd.webp";
import logo7 from "@/assets/approved-logos/skorch.webp";
import logo8 from "@/assets/approved-logos/tavo-chicken.webp";
import logo9 from "@/assets/approved-logos/vyta.webp";
import logo10 from "@/assets/approved-logos/moktl.webp";
import logo11 from "@/assets/approved-logos/rise-and-griddle.webp";
import cafe from "@/assets/cafe1-logo.webp";
const marks: Record<string, string> = {
  classics: cafe,
  dulcis:
    "https://dulciscakes.com/__l5e/assets-v1/e43c96ff-b4ae-4673-b7e4-aab8279ededd/dulcis-logo-transparent.png",
  souvano: logo0,
  paratique: logo1,
  icova: logo2,
  "tarka-box": logo3,
  nusara: logo4,
  pastarivo: logo5,
  loadd: logo6,
  skorch: logo7,
  tarvo: logo8,
  vyta: logo9,
  moktl: logo10,
  "rise-n-griddle": logo11,
};
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { CAFE_RANGES, DULCIS_CAKES_URL, rangeLabel } from "@/lib/cafe-ranges";

export function CafeRanges() {
  return (
    <section
      className="mx-auto max-w-6xl px-4 py-12 sm:py-16"
      aria-labelledby="cafe-ranges"
    >
      <div className="mb-6 max-w-2xl">
        <h2
          id="cafe-ranges"
          className="font-display text-3xl font-bold sm:text-4xl"
        >
          Find your flavour
        </h2>
        <p className="mt-2 text-muted-foreground">
          Distinct menus, one Café 1 basket. Choose a kitchen and customise your
          order.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {CAFE_RANGES.map((range) => (
          <Link
            key={range.id}
            to="/menu"
            search={{ brand: range.id }}
            className={`group flex min-h-32 flex-col justify-between rounded-2xl p-4 sm:p-5 ${range.colour}`}
          >
            <div>
              <img
                alt=""
                src={marks[range.id]}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.hidden = true;
                }}
                className="mb-4 h-24 w-full rounded-xl bg-white object-contain p-2"
              />
              <h3 className="font-display text-xl font-bold leading-tight sm:text-2xl">
                {rangeLabel(range)}
              </h3>
              <p className="mt-2 text-xs opacity-85 sm:text-sm">
                {range.detail}
              </p>
            </div>
            <ArrowUpRight
              aria-hidden
              className="mt-3 h-5 w-5 self-end transition-transform group-hover:-translate-y-1 group-hover:translate-x-1"
            />
          </Link>
        ))}
      </div>
      <div className="mt-5 flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:p-7">
        <div>
          <h3 className="font-display text-2xl font-bold">Dulcis Cakes</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Celebration cakes, indulgent desserts and sweet gifts. Order
            separately on the Dulcis website.
          </p>
        </div>
        <a
          href={DULCIS_CAKES_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground"
        >
          Visit Dulcis <ArrowUpRight className="h-4 w-4" aria-hidden />
        </a>
      </div>
    </section>
  );
}
