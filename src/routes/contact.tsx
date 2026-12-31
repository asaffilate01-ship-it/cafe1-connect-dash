import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { MapPin, Phone, Mail, Clock, ArrowUpRight } from "lucide-react";
import { localBusinessJsonLd, NAP } from "@/lib/nap";
import { breadcrumbJsonLd, canonicalLink, jsonLdScript, seoMeta, webPageJsonLd } from "@/lib/seo";

const title = "Contact Café 1 St Albans | Hours, Address & Directions";
const description =
  "Find Café 1 at St Albans Crown Court, 6 Bricket Road, St Albans, AL1 3JU. Open Monday–Friday 9am–4pm, excluding bank holidays. Call 01727 753228.";

const STORE = {
  lat: 51.7522619,
  lng: -0.3352086,
  label: "Café 1, St Albans Crown Court",
  kind: "store" as const,
};
const DIRECTIONS_URL =
  "https://www.google.com/maps/dir/?api=1&destination=" +
  encodeURIComponent("6 Bricket Road, St Albans, AL1 3JU");

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: seoMeta({ title, description, path: "/contact" }),
    links: [canonicalLink("/contact")],
    scripts: [
      jsonLdScript(localBusinessJsonLd("https://cafe1stalbans.co.uk/icon-512.png")),
      jsonLdScript(webPageJsonLd({ name: title, description, path: "/contact" })),
      jsonLdScript(
        breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Contact Café 1", path: "/contact" },
        ]),
      ),
    ],
  }),
  component: Contact,
});

function Contact() {
  const rows = [
    {
      icon: Phone,
      label: "Call",
      value: "01727 753228",
      href: "tel:" + NAP.telephone.replaceAll(" ", ""),
    },
    { icon: Mail, label: "Email", value: NAP.email, href: "mailto:" + NAP.email },
    {
      icon: Clock,
      label: "Open",
      value: "Mon–Fri · 9am–4pm · weekends and bank holidays closed",
    },
  ];
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
        <h1 className="font-display text-4xl sm:text-5xl font-bold">Say hello</h1>
        <p className="mt-3 text-lg text-muted-foreground">
          Pop in for a coffee, or reach out any time.
        </p>
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border bg-card overflow-hidden sm:col-span-2">
            <div className="flex flex-wrap items-start gap-3 p-4">
              <span className="icon-3d h-12 w-12 shrink-0">
                <MapPin className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Visit
                </p>
                <p className="mt-1 text-lg font-semibold leading-snug">
                  Café 1, St Albans Crown Court, 6 Bricket Road, St Albans, AL1 3JU
                </p>
                <a
                  href={DIRECTIONS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary-soft px-3.5 py-1.5 text-sm font-semibold text-primary transition-colors hover:bg-accent"
                >
                  Get directions
                  <ArrowUpRight className="h-4 w-4" />
                </a>
              </div>
            </div>
            <div className="px-3 pb-3">
              <iframe
                title="Map showing Café 1 at St Albans Crown Court, 6 Bricket Road, St Albans, AL1 3JU"
                src={`https://www.google.com/maps/embed?origin=mfe&pb=!1m3!2m1!1s${STORE.lat},${STORE.lng}!6i16`}
                className="h-36 sm:h-56 w-full rounded-xl border border-border"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>
          </div>
          {rows.map((r) => (
            <div
              key={r.label}
              className="flex min-w-0 items-start gap-3 rounded-2xl border bg-card p-4"
            >
              <span className="icon-3d-soft h-12 w-12 shrink-0">
                <r.icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  {r.label}
                </p>
                {r.href ? (
                  <a
                    href={r.href}
                    className="flex min-h-11 items-center font-semibold text-primary underline [overflow-wrap:anywhere]"
                  >
                    {r.value}
                  </a>
                ) : (
                  <p className="mt-1 font-semibold leading-snug">{r.value}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
