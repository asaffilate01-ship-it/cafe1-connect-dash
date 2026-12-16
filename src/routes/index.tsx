import { Renovation } from "@/components/renovation";
import { renovating } from "@/lib/renovation";
import { createFileRoute } from "@tanstack/react-router";
import { Home } from "@/components/cafe-home";
import heroImage from "@/assets/cafe1-hero.webp";
import { localBusinessJsonLd } from "@/lib/nap";
import {
  absoluteUrl,
  canonicalLink,
  jsonLdScript,
  seoMeta,
  webPageJsonLd,
} from "@/lib/seo";

const title = "Halal Café in St Albans | Breakfast & Lunch | Café 1";
const description =
  "Visit Café 1 for halal breakfast and lunch in St Albans: all-day breakfast, Desi favourites, hot meals and coffee at Crown Court, AL1 3JU.";

export const Route = createFileRoute("/")({
  loader: () => ({ closed: renovating() }),
  head: ({ loaderData }) =>
    loaderData?.closed
      ? {
          meta: seoMeta({
            title: "Café 1 St Albans | Back on 4 January 2027",
            description:
              "Our site is under renovation. We’ll be back online on Monday 4 January 2027 at 9am.",
            path: "/",
            image: heroImage,
          }),
          links: [canonicalLink("/")],
        }
      : {
          meta: seoMeta({ title, description, path: "/", image: heroImage }),
          links: [
            canonicalLink("/"),
            {
              rel: "preload",
              as: "image",
              href: heroImage,
              fetchPriority: "high",
            },
          ],
          scripts: [
            jsonLdScript(localBusinessJsonLd(absoluteUrl(heroImage))),
            jsonLdScript(
              webPageJsonLd({
                name: title,
                description,
                path: "/",
                about: [
                  "Halal café in St Albans",
                  "Breakfast in St Albans",
                  "Lunch in St Albans",
                ],
              }),
            ),
          ],
        },
  component: CafeLanding,
});

function CafeLanding() {
  return Route.useLoaderData().closed ? <Renovation /> : <Home />;
}
