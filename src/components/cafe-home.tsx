import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ArrowRight, Phone } from "lucide-react";
import { CounterBoard } from "./counter-board";
import { CafeNews } from "@/components/cafe-news";
import { CafeRanges } from "@/components/cafe-ranges";
import { CafePrint } from "@/components/cafe-print";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { PromoBanner } from "@/components/promo-banner";
import { PromoCarousel } from "@/components/promo-carousel";
import { StoreStatus } from "@/components/store-status";
import { NAP } from "@/lib/nap";
import { useJurySession } from "@/lib/jury-session";
import { useTab } from "@/lib/tab";
import heroImage from "@/assets/cafe1-hero.webp";
import "./cafe-front.css";

const guides = [
  { href: "/breakfast-st-albans", label: "All-day breakfast" },
  { href: "/lunch-st-albans", label: "Lunch in St Albans" },
  { href: "/halal-food-st-albans", label: "Our halal menu" },
  { href: "/order-direct", label: "Ordering direct" },
];

export function Home() {
  const jury = useJurySession();
  const tab = useTab();
  const destination = jury ? "/jury-menu" : tab?.judicial ? "/judges" : "/menu";
  return (
    <div className="cafe-front">
      <SiteHeader />
      <nav className="counter-paths front-width" aria-label="Quick links">
        <a href="/menu">Public menu</a>
        <a href="/juror">Jurors</a>
        <a href="/judges">Judges</a>
        <a href="/court-staff">Court staff</a>
        <a href="#visit">Visit</a>
      </nav>
      <section className="front-welcome">
        <div className="front-width front-hero">
          <div className="front-intro">
            <p className="front-label">St Albans Crown Court · Bricket Road</p>
            <h1>
              Breakfast.
              <br />
              Lunch.
              <br />
              <em>Coffee.</em>
            </h1>
            <p>
              Full English or Full Desi, even at lunchtime. Order as a guest for
              collection, or check delivery to your postcode.
            </p>
            <div className="front-actions">
              <Link
                className="front-order"
                to={destination}
                search={{ code: undefined, room: undefined }}
              >
                Choose your food <ArrowRight size={19} />
              </Link>
              {destination === "/menu" ? (
                <Link to="/menu" search={{ offers: true }}>
                  View offers
                </Link>
              ) : (
                <a href="#visit">Plan a visit</a>
              )}
            </div>
            <StoreStatus />
          </div>
          <div className="front-photo">
            <img
              src={heroImage}
              alt="A table at Café 1 with breakfast, fish and chips and a cup of tea"
              width={1200}
              height={960}
              fetchPriority="high"
            />
            <div aria-hidden="true">
              <CafePrint section="drinks" />
            </div>
          </div>
        </div>
      </section>
      {destination === "/menu" && (
        <nav className="counter-paths front-width" aria-label="Café services">
          <a href="/auth">Join for loyalty rewards →</a>
          <a href="#catering">Event catering</a>
          <a href="/blog">Food guides</a>
        </nav>
      )}
      <PromoBanner />
      {destination === "/menu" && <CafeRanges />}
      {destination === "/menu" && <CounterBoard />}
      <div className="front-width">
        <PromoCarousel />
      </div>
      <section id="visit" className="front-visit" aria-labelledby="visit-title">
        <div className="front-width">
          <div>
            <p className="front-label">Find us</p>
            <h2 id="visit-title">Café 1 St Albans</h2>
            <p>
              {NAP.streetAddress}, {NAP.postalCode}
            </p>
            <a href={"tel:" + NAP.telephone.replaceAll(" ", "")}>
              <Phone size={16} />
              {NAP.telephone}
            </a>
          </div>
          <div>
            <p className="front-label">Opening hours</p>
            <h3>Monday to Friday</h3>
            <p>
              {NAP.openTime} – {NAP.closeTime}
            </p>
            <p>Closed weekends and bank holidays</p>
          </div>
          <nav aria-label="Café guides">
            {guides.map(({ href, label }) => (
              <a href={href} key={href}>
                {label}
                <ArrowUpRight size={16} />
              </a>
            ))}
          </nav>
        </div>
      </section>
      <CafeNews />
      <SiteFooter />
    </div>
  );
}
