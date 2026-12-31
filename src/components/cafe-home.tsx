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
import { marketplaces } from "@/lib/partner-coverage";
import heroImage from "@/assets/cafe1-hero.webp";
import "./cafe-front.css";

const guides = [
  { href: "/breakfast-st-albans", label: "All-day breakfast" },
  { href: "/lunch-st-albans", label: "Lunch in St Albans" },
  { href: "/halal-food-st-albans", label: "Our halal menu" },
  { href: "/order-direct", label: "Ordering direct" },
];

export function Home() {
  return (
    <div className="cafe-front">
      <SiteHeader />
      <section className="front-welcome">
        <div className="front-width front-hero">
          <div className="front-intro">
            <p className="front-label">St Albans Crown Court · 6 Bricket Road</p>
            <h1>
              Breakfast.
              <br />
              Lunch.
              <br />
              <em>Coffee.</em>
            </h1>
            <p>
              Full English or Full Desi, even at lunchtime. Order as a guest for
              collection or local delivery. Delivery costs £2.99 with no minimum order.
            </p>
            <div className="front-actions">
              <Link
                className="front-order"
                to="/menu"
              >
                Choose your food <ArrowRight size={19} />
              </Link>
              <Link to="/menu" search={{ offers: true }}>View offers</Link>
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
      <nav className="counter-paths front-width" aria-label="Café services">
        <a href="/auth">Join for loyalty rewards →</a>
        <a href="#catering">Event catering</a>
        <a href="#delivery-apps">Delivery apps</a>
        <a href="#visit">Visit us</a>
      </nav>
      <PromoBanner />
      <CafeRanges />
      <CounterBoard />
      <div className="front-width">
        <PromoCarousel />
      </div>
      <CafeNews />
      <section className="front-width local-spread" aria-label="Delivery and local guide">
        <div id="delivery-apps">
          <p className="front-label">Delivery apps</p>
          <h2>Prefer your usual app?</h2>
          <p>Check your postcode, fees and delivery times in the app. On Deliveroo, search for Café 1 St Albans.</p>
          <nav aria-label="Delivery platforms">
            {marketplaces.map(({ key, label, home, storefront, alias }) => (
              <a key={key} href={storefront ?? home} target="_blank" rel="noopener noreferrer">
                {label}{alias && ` · ${alias}`} <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            ))}
          </nav>
        </div>
        <div>
          <p className="front-label">About St Albans</p>
          <h2>A day in the city</h2>
          <p>Start with a Desi breakfast on Bricket Road. Explore the city’s Roman past at Verulamium Museum or see what’s on at St Albans Museum + Gallery.</p>
          <nav aria-label="Explore St Albans">
            <a href="https://www.enjoystalbans.com/">Plan a visit <ArrowUpRight size={16} aria-hidden="true" /></a>
            <a href="https://www.stalbansmuseums.org.uk/">St Albans Museums <ArrowUpRight size={16} aria-hidden="true" /></a>
          </nav>
        </div>
      </section>
      <section id="visit" className="front-visit" aria-labelledby="visit-title">
        <div className="front-width">
          <div>
            <p className="front-label">Find us</p>
            <h2 id="visit-title">Café 1 St Albans</h2>
            <p>
              {NAP.streetAddress}, {NAP.addressLocality}, {NAP.postalCode}
            </p>
            <p>Everyone is welcome inside the Crown Court after security checks.</p>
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
      <SiteFooter />
    </div>
  );
}
