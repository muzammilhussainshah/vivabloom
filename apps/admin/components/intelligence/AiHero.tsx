import Link from "next/link";
import { HeroSearch } from "@/components/intelligence/HeroSearch";

export interface AiHeroStats {
  checked: number;
  promote: number;
  advertisers: number;
  watched: number;
  newAlerts: number;
}

/**
 * Store Checker header: a calm dark panel with one search (store or
 * advertiser) and a thin row of key numbers. Deliberately restrained — one
 * soft glow, no motion.
 */
export function AiHero({ stats, prefill }: { stats: AiHeroStats; prefill?: string }) {
  const items = [
    { label: "Stores analysed", value: stats.checked, href: "/intelligence" },
    { label: "Worth promoting", value: stats.promote, href: "/intelligence" },
    { label: "Advertisers tracked", value: stats.advertisers, href: "/intelligence/opportunities" },
    { label: "Competitor alerts", value: stats.newAlerts, href: "/intelligence/competitors", highlight: stats.newAlerts > 0 },
  ];
  return (
    <header className="relative overflow-hidden rounded-2xl border border-[#163a30] bg-[#0b1f19] text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(900px_320px_at_50%_-10%,rgba(16,185,129,0.16),transparent_70%)]" />
      <div className="relative mx-auto max-w-3xl px-5 pb-9 pt-10 text-center md:px-8 md:pb-10 md:pt-12">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300/90">
          <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden="true">
            <path d="M10 1.5l1.7 4.6 4.6 1.7-4.6 1.7L10 14.1 8.3 9.5 3.7 7.8l4.6-1.7L10 1.5z" />
          </svg>
          Store Intelligence
        </p>
        <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight md:text-[40px]">Is this store worth promoting?</h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/60 md:text-[15px]">
          Terms, reviews, Google Ads rules, products and competitors — analysed by AI, with every finding linked to its source.
        </p>
        <div className="mt-7 text-left">
          <HeroSearch prefill={prefill} />
        </div>
      </div>
      <div className="relative grid grid-cols-2 border-t border-white/10 sm:grid-cols-4">
        {items.map((s, i) => (
          <Link
            key={s.label}
            href={s.href}
            className={`px-5 py-4 transition-colors hover:bg-white/[0.04] md:px-6 ${i % 2 ? "border-l border-white/10" : ""} ${i >= 2 ? "border-t border-white/10 sm:border-t-0" : ""} ${i === 2 ? "sm:border-l" : ""}`}
          >
            <p className="text-xs text-white/50">{s.label}</p>
            <p className={`mt-1 text-xl font-semibold tabular-nums ${s.highlight ? "text-amber-300" : "text-white"}`}>{s.value.toLocaleString()}</p>
          </Link>
        ))}
      </div>
    </header>
  );
}
