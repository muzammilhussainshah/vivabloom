import Link from "next/link";
import { RemoteImage } from "./RemoteImage";
import { CoverPlaceholder } from "./CoverPlaceholder";
import type { BlogPostCard } from "@/lib/data";

function formatDate(dateStr?: string | null) {
  if (!dateStr) return null;
  return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** One dense list row (small thumb + title + date) — used by LoadMoreArticles for the catch-all "Fresh This Week" list instead of a repeated card grid. */
export function FreshWeekRow({ post }: { post: BlogPostCard }) {
  const date = formatDate(post.publishedAt);

  return (
    <Link
      href={`/blog/${post.slug}`}
      className="group flex items-center gap-4 border-b border-border py-4 first:pt-0 last:border-b-0"
    >
      {post.coverImage ? (
        <RemoteImage
          src={post.coverImage}
          alt={post.title}
          sizes="56px"
          className="aspect-square w-14 shrink-0 rounded-base"
          imgClassName="object-cover"
        />
      ) : (
        <CoverPlaceholder compact className="aspect-square w-14 shrink-0 rounded-base" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="line-clamp-2 font-serif text-base font-semibold text-text group-hover:text-brand-primary">
          {post.title}
        </p>
        <p className="text-xs text-text-muted">
          {[post.category?.name, date]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
    </Link>
  );
}
