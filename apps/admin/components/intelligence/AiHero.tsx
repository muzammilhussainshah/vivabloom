import Link from "next/link";
import type { ReactNode } from "react";
import { HeroSearch } from "@/components/intelligence/HeroSearch";
import { CountUp } from "@/components/intelligence/CountUp";

export interface AiHeroStats {
  checked: number;
  promote: number;
  advertisers: number;
  watched: number;
  newAlerts: number;
}

/**
 * Store Checker header — light and airy: soft mint→white wash, two very faint
 * drifting colour glows, a dotted texture, one search (store or advertiser)
 * and four clickable stat cards. Content fades up once on load; all motion is
 * off for people who ask for reduced motion.
 */
export function AiHero({ stats, prefill }: { stats: AiHeroStats; prefill?: string }) {
  const items: { label: string; value: number; sub: string; href: string; icon: ReactNode; tint: string; alert?: boolean }[] = [
    { label: "Stores analysed", value: stats.checked, sub: "researched by AI", href: "/intelligence", icon: ICON.spark, tint: "bg-brand-primary/10 text-brand-primary ring-brand-primary/15" },
    { label: "Worth promoting", value: stats.promote, sub: "passed every check", href: "/intelligence", icon: ICON.check, tint: "bg-teal-50 text-teal-600 ring-teal-100" },
    { label: "Advertisers tracked", value: stats.advertisers, sub: `${stats.watched} on your watchlist`, href: "/intelligence/opportunities", icon: ICON.radar, tint: "bg-sky-50 text-sky-600 ring-sky-100" },
    { label: "Competitor alerts", value: stats.newAlerts, sub: stats.newAlerts ? "new since you last looked" : "all caught up", href: "/intelligence/competitors", icon: ICON.bell, tint: stats.newAlerts ? "bg-amber-50 text-amber-600 ring-amber-100" : "bg-slate-50 text-slate-500 ring-slate-100", alert: stats.newAlerts > 0 },
  ];

  return (
    <header className="relative isolate overflow-hidden rounded-3xl border border-emerald-100/80 bg-gradient-to-b from-[#f2fbf7] via-white to-white shadow-[0_1px_2px_rgba(16,24,20,0.04),0_20px_50px_-30px_rgba(15,118,110,0.25)]">
      {/* Soft background: drifting glows + dotted texture */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="ai-aurora absolute -left-20 -top-28 h-80 w-[28rem] rounded-full bg-emerald-200/45 blur-3xl" />
        <div className="ai-aurora-alt absolute -right-16 -top-16 h-72 w-96 rounded-full bg-sky-200/40 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(15,118,110,0.10)_1px,transparent_1px)] [background-size:20px_20px] [mask-image:radial-gradient(ellipse_at_50%_0%,#000_20%,transparent_70%)]" />
      </div>

      <div className="mx-auto max-w-3xl px-5 pt-10 text-center md:px-8 md:pt-14">
        <p className="ai-fade-up inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-brand-primary shadow-sm ring-1 ring-brand-primary/20 backdrop-blur">
          <span className="relative flex h-2 w-2">
            <span className="ai-ping absolute inline-flex h-full w-full rounded-full bg-brand-primary/50" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-primary" />
          </span>
          AI Store Intelligence
        </p>
        <h1 className="ai-fade-up mt-4 text-[30px] font-semibold leading-[1.12] tracking-tight text-slate-900 [animation-delay:60ms] md:text-[44px]">
          Is this store{" "}
          <span className="ai-shimmer-slow bg-gradient-to-r from-brand-primary via-emerald-500 to-brand-primary bg-clip-text text-transparent">worth promoting?</span>
        </h1>
        <p className="ai-fade-up mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-slate-500 [animation-delay:120ms]">
          Terms, reviews, Google Ads rules, products and competitors — analysed by AI, with every finding linked to its source.
        </p>
        <div className="ai-fade-up mt-8 text-left [animation-delay:180ms]">
          <HeroSearch prefill={prefill} />
        </div>
      </div>

      <div className="mx-auto grid max-w-5xl grid-cols-2 gap-3 px-5 pb-6 pt-9 md:grid-cols-4 md:px-8 md:pb-8">
        {items.map((s, i) => (
          <Link
            key={s.label}
            href={s.href}
            style={{ animationDelay: `${240 + i * 60}ms` }}
            className="ai-fade-up group rounded-2xl border border-slate-200/70 bg-white/80 p-4 backdrop-blur transition-all duration-300 hover:-translate-y-1 hover:border-brand-primary/25 hover:shadow-[0_16px_32px_-18px_rgba(31,111,92,0.45)]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">{s.label}</span>
              <span className={`grid h-7 w-7 place-items-center rounded-lg ring-1 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6 ${s.tint}`}>{s.icon}</span>
            </div>
            <p className={`mt-2 text-2xl font-semibold tabular-nums ${s.alert ? "text-amber-600" : "text-slate-900"}`}><CountUp value={s.value} delay={300 + i * 80} /></p>
            <p className="mt-0.5 text-xs text-slate-400 transition-colors group-hover:text-slate-500">{s.sub}</p>
          </Link>
        ))}
      </div>
    </header>
  );
}

const ICON = {
  spark: (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden="true">
      <path d="M10 1.5l1.7 4.6 4.6 1.7-4.6 1.7L10 14.1 8.3 9.5 3.7 7.8l4.6-1.7L10 1.5zm5.5 10l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z" />
    </svg>
  ),
  check: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true">
      <path d="M5 10.5l3.2 3.2L15 7" />
    </svg>
  ),
  radar: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-3.5 w-3.5" aria-hidden="true">
      <circle cx="10" cy="10" r="7" />
      <circle cx="10" cy="10" r="3.5" />
      <path d="M10 10l4.5-4.5" />
    </svg>
  ),
  bell: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true">
      <path d="M5 8a5 5 0 0110 0c0 4 1.5 5.5 1.5 5.5h-13S5 12 5 8zM8.5 16.5a1.6 1.6 0 003 0" />
    </svg>
  ),
};
