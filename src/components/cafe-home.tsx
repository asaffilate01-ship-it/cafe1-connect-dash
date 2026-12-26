import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ArrowRight, Phone } from "lucide-react";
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
      <section className="front-welcome">
        <div className="front-width front-hero">
          <div className="front-intro">
            <p className="front-label">Bricket Road · St Albans</p>
            <h1>
              Full English.
              <br />
              Full Desi.
              <br />
              <em>One Café 1.</em>
            </h1>
            <p>
              Breakfast all day, lunch and coffee at St Albans Crown Court.
              Dine in, collect or check your delivery postcode.
            </p>
            <div className="front-actions">
              <Link
                className="front-order"
                to={destination}
                search={{ code: undefined, room: undefined }}
              >
                Order now <ArrowRight size={19} />
              </Link>
              {destination==="/menu" ? <Link to="/menu" search={{offers:true}}>View offers</Link> : <a href="#visit">Plan a visit</a>}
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
      <PromoBanner />
      {destination === "/menu" && <CafeRanges />}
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
