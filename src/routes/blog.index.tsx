import { useState } from "react";
import { FoodLinks } from "@/components/food-links";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { Calendar, ArrowRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { breadcrumbJsonLd, canonicalLink, jsonLdScript, seoMeta, webPageJsonLd } from "@/lib/seo";

const title = "St Albans Food Guide | Breakfast, Lunch & Café News";
const description =
  "Local guides to halal breakfast, lunch, coffee and food near St Albans Crown Court, plus practical updates from the Café 1 team.";

async function fetchPublishedPosts() {
  const { data, error } = await supabase
    .from("blog_posts")
    .select("id,slug,title,excerpt,cover_url,author,tags,published_at,created_at,updated_at")
    .eq("published", true)
    .order("published_at", { ascending: false, nullsFirst: false });
  if (error) throw error;
  return (data ?? []) as Post[];
}

const loadPublishedPosts = () => fetchPublishedPosts().catch(() => null);

export const Route = createFileRoute("/blog/")({
  loader: loadPublishedPosts,
  head: () => ({
    meta: seoMeta({ title, description, path: "/blog", image: "/blog/halal-breakfast.jpg" }),
    links: [canonicalLink("/blog")],
    scripts: [
      jsonLdScript(webPageJsonLd({ name: title, description, path: "/blog" })),
      jsonLdScript(
        breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "St Albans food guide", path: "/blog" },
        ]),
      ),
    ],
  }),
  component: BlogIndex,
});

type Post = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  cover_url: string | null;
  author: string | null;
  tags: string[];
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

function BlogIndex() {
  const initialPosts = Route.useLoaderData();
  const [query, search] = useState("");
  const {
    data: posts,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery<Post[]>({
    queryKey: ["blog-posts"],
    queryFn: fetchPublishedPosts,
    initialData: initialPosts ?? undefined,
    retry: false,
  });

  const words = query.trim().toLowerCase().split(/\s+/);
  const filtered = (posts ?? []).filter((p) => {
    const text = [p.title, p.excerpt, ...(p.tags ?? [])].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <header className="mb-2">
          <p className="text-sm font-semibold uppercase tracking-widest text-primary">
            St Albans food guide
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-5xl">
            From the Café 1 kitchen
          </h1>
          <FoodLinks />
          {!query && <section className="my-6 grid gap-6 rounded-2xl bg-muted p-5 md:grid-cols-2" aria-label="Kitchen notes">
            <article><h2 className="font-display text-2xl font-bold">Breakfast after the morning rush</h2>
            <p className="my-3">Heading down Bricket Road at lunchtime and still thinking about breakfast? Compare the Full English with our Full Desi, a combination of paratha, omelette and chickpeas. Tear off a corner of the flatbread to scoop up the chickpeas, then save a bite for the last of the omelette.</p>
            <a className="inline-flex min-h-11 items-center font-bold underline" href="/menu?category=breakfast">See today’s breakfast choices →</a></article>
            <article><h2 className="font-display text-2xl font-bold">A better break for the whole team</h2>
            <p className="my-3">For a meeting in St Albans, start with the break time and work backwards. Allow time to collect the food, lay out labelled portions and separate drinks from the lunch queue. Check dietary needs before choosing a shared cake and speak to the café about allergens before ordering.</p>
            <a className="inline-flex min-h-11 items-center font-bold underline" href="/#catering">Plan event catering →</a></article>
          </section>}
          <div className="flex gap-3 items-center">
            <input
              type="search"
              value={query}
              onChange={(e) => search(e.target.value)}
              aria-label="Search guides"
              placeholder="Search stories, dishes or topics"
              className="min-w-0 flex-1 rounded-xl border bg-card px-4 py-3"
            />
            {query && (
              <button
                className="min-h-11 font-semibold text-primary underline"
                onClick={() => search("")}
              >
                Clear
              </button>
            )}
          </div>
          <nav aria-label="Popular local guides" className="mt-2 flex flex-wrap gap-3">
            {[
              ["/breakfast-st-albans", "Breakfast"],
              ["/halal-food-st-albans", "Halal food"],
              ["/lunch-st-albans", "Lunch"],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 hover:text-primary"
              >
                {label}
              </a>
            ))}
          </nav>
        </header>

        {isLoading && (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 6 }, (_, n) => (
              <li key={n} className="overflow-hidden rounded-2xl border border-border bg-card">
                <Skeleton className="aspect-[16/9] w-full rounded-none" />
                <div className="space-y-2 p-4">
                  <Skeleton className="h-5 w-4/5" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              </li>
            ))}
          </ul>
        )}
        <span className="mb-3 block text-sm text-muted-foreground" role="status" aria-live="polite">
          {isLoading
            ? "Loading stories…"
            : posts?.length
              ? filtered.length
                ? filtered.length + " " + (filtered.length === 1 ? "story" : "stories")
                : "No matching stories. Try another topic."
              : ""}
        </span>
        {isError && !posts && (
          <p role="alert">
            Stories couldn’t load.{" "}
            <button
              className="min-h-11 text-primary underline"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              Try again
            </button>
          </p>
        )}
        {!isError && !isLoading && (!posts || posts.length === 0) && (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-muted-foreground">
            No posts published yet. Check back soon.
          </div>
        )}

        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <li
              key={p.id}
              className="group overflow-hidden rounded-2xl border border-border bg-card transition-transform hover:-translate-y-0.5"
            >
              <Link to="/blog/$slug" params={{ slug: p.slug }} className="block">
                <div className="aspect-[16/9] w-full overflow-hidden bg-muted">
                  {p.cover_url ? (
                    <img
                      src={p.cover_url}
                      alt={p.title}
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      loading="lazy"
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center bg-primary-soft text-primary">
                      <span className="font-display text-2xl">Café 1</span>
                    </div>
                  )}
                </div>
                <div className="p-5">
                  {p.tags && p.tags.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {p.tags.slice(0, 3).map((t) => (
                        <span
                          key={t}
                          className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                  <h2 className="font-display text-xl font-bold leading-snug group-hover:text-primary">
                    {p.title}
                  </h2>
                  {p.excerpt && (
                    <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{p.excerpt}</p>
                  )}
                  <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDate(p.published_at ?? p.created_at)}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-primary">
                      Read <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return "";
  }
}
