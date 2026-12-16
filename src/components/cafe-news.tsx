import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
export function CafeNews() {
  const { data } = useQuery({
    queryKey: ["cafe-home", "published-posts"],
    staleTime: 60000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("blog_posts")
        .select("slug,title,cover_url,excerpt,published_at")
        .eq("published", true)
        .order("published_at", { ascending: false, nullsFirst: false })
        .limit(3);
      if (error) throw error;
      return data;
    },
  });
  return (
    <section
      aria-labelledby="cafe-news"
      className="mx-auto max-w-6xl px-4 py-12"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2
          id="cafe-news"
          className="font-display text-3xl font-bold sm:text-4xl"
        >
          From the Café 1 blog
        </h2>
        <Link
          to="/blog"
          className="inline-flex min-h-11 items-center font-semibold text-primary"
        >
          All stories →
        </Link>
      </div>
      <p className="mt-2 text-muted-foreground">
        Local food guides, café news and ideas for your next lunch in St Albans.
      </p>
      <div className="mt-6 grid gap-6 sm:grid-cols-3">
        {data?.map((post) => (
          <Link
            key={post.slug}
            to="/blog/$slug"
            params={{ slug: post.slug }}
            className="group overflow-hidden rounded-2xl border bg-card"
          >
            {post.cover_url && (
              <img
                loading="lazy"
                className="aspect-[16/10] w-full object-cover"
                alt=""
                src={post.cover_url}
              />
            )}
            <div className="p-5">
              <h3 className="font-display text-xl font-bold group-hover:text-primary">
                {post.title}
              </h3>
              {post.excerpt && (
                <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">
                  {post.excerpt}
                </p>
              )}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
