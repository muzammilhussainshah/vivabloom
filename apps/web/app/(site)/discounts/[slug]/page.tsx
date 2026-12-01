import { permanentRedirect } from "next/navigation";

/**
 * Legacy/display-path alias: /discounts/im8_health -> /stores/im8-health.
 * Google Ads showed /discounts/<slug> as a display path, and that URL 404'd —
 * a landing-page-quality problem for ad review. Store slugs use hyphens, so
 * underscores are normalised before redirecting. If the store doesn't exist,
 * the /stores route renders its own 404.
 */
export default async function DiscountsAlias({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const normalised = decodeURIComponent(slug).trim().toLowerCase().replace(/[_\s]+/g, "-");
  permanentRedirect(`/stores/${encodeURIComponent(normalised)}`);
}
