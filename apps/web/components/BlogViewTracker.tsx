"use client";

import { useEffect } from "react";

/**
 * Records one real view of a blog post (+1 via /api/blog-views) and renders
 * nothing. View counts are deliberately NOT shown on the public site: the
 * stored numbers include legacy mocked/seeded values, and displaying them
 * reads as fake social proof (a Google Ads policy concern). The count is
 * kept for internal use in the admin only.
 */
export function BlogViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    fetch("/api/blog-views", {
      method: "POST",
      body: JSON.stringify({ type: "blog", id: slug }),
      keepalive: true,
      headers: { "Content-Type": "application/json" },
    }).catch(() => {});
  }, [slug]);

  return null;
}
