import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { loadPublicMenu } from "@/lib/public-menu";
import { NAP } from "@/lib/nap";

const ranges = [
  ["dulcis", "Dulcis", "Cakes & desserts"],
  ["icova", "Icova", "Coffee & milkshakes"],
  ["vyta", "Vyta", "Smoothies & juices"],
  ["moktl", "Moktl", "Mocktails"],
] as const;

export function CounterBoard() {
  const { data, isError, isPaused } = useQuery({
    queryKey: ["menu"],
    queryFn: loadPublicMenu,
    staleTime: 30000,
    refetchInterval: 60000,
  });
  const items =
    isError || isPaused || data?.unavailable ? [] : (data?.items ?? []);
  const available = ranges.filter(([brand]) =>
    items.some((i) => !i.juror_menu && i.kitchen === brand),
  );
  return (
    <div className="front-width">
      {available.length > 0 && (
        <nav
          aria-label="Drinks and desserts on the menu"
          className="counter-ranges"
        >
          {available.map(([brand, title, detail]) => (
            <Link to="/menu" key={brand} search={{ brand }} data-range={brand}>
              <strong>
                {title} <span aria-hidden="true">→</span>
              </strong>
              {detail}
            </Link>
          ))}
        </nav>
      )}
      <section className="counter-events" id="catering">
        <div>
          <p className="front-label">Event catering · St Albans</p>
          <h2>Lunch for a crowd?</h2>
          <p>
            Planning a team lunch or a celebration? Tell us the date, serving
            time, area and number of guests. We’ll check the menu and quote
            before you book.
          </p>
        </div>
        <div>
          <a
            href={
              "mailto:" +
              NAP.email +
              "?subject=Event%20catering&body=" +
              encodeURIComponent(
                "Date and time\nArea\nGuest count\nFood and drink preferences\nCollection or delivery\n",
              )
            }
          >
            Request a quote →
          </a>
          <a href={"tel:" + NAP.telephone.replaceAll(" ", "")}>
            {NAP.telephone}
          </a>
        </div>
      </section>
    </div>
  );
}
