import { Link } from "@tanstack/react-router";
import { CalendarDays, ArrowRight } from "lucide-react";
import { useWeeklySpecial } from "@/hooks/use-weekly-special";
import { WEEKLY_SPECIALS } from "@/lib/weekly-specials";

export function WeeklySpecials() {
  const today = useWeeklySpecial();
  return (
    <section aria-labelledby="weekly-specials-heading" className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
            <CalendarDays className="h-4 w-4" aria-hidden="true" /> Weekday favourites
          </p>
          <h2 id="weekly-specials-heading" className="mt-2 font-display text-3xl font-bold">A different focus every day</h2>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">Our full menu remains available whenever we are open, subject to stock. Discover the featured dishes each weekday.</p>
        </div>
        <Link to="/menu" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-primary px-4 text-sm font-semibold text-primary hover:bg-primary-soft">
          Explore the full menu <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {WEEKLY_SPECIALS.map((special) => (
          <article key={special.day} className={`rounded-2xl border p-4 ${today?.day === special.day ? "border-primary bg-primary-soft" : "border-border bg-card"}`}>
            <p className="text-xs font-bold uppercase tracking-wide text-primary">{special.day}{today?.day === special.day ? " · Today's focus" : ""}</p>
            <h3 className="mt-2 font-display text-xl font-bold">{special.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{special.description}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
