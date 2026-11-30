import { CheckForm } from "@/components/intelligence/CheckForm";

export interface AiHeroStats {
  checked: number;
  promote: number;
  advertisers: number;
  watched: number;
  newAlerts: number;
}

const CAPABILITIES = ["Trust verdict", "Affiliate terms", "Google Ads rules", "Competitor ads", "City demand", "Top products"];

/**
 * The Store Checker's "AI" hero: dark aurora background, live stats, the
 * main check bar with a shimmering glow, and the advertiser search.
 */
export function AiHero({ stats, prefill }: { stats: AiHeroStats; prefill?: string }) {
  return (
    <header className="relative isolate overflow-hidden rounded-3xl bg-[#06120e] px-5 py-9 text-white shadow-[0_24px_60px_-30px_rgba(6,18,14,0.8)] md:px-10 md:py-12">
      {/* Background: aurora glows + grid */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="ai-aurora absolute -left-24 -top-32 h-[420px] w-[520px] rounded-full bg-[#1f8a6b] opacity-40 blur-[110px]" />
        <div className="ai-aurora-alt absolute -right-20 top-10 h-[380px] w-[460px] rounded-full bg-[#4f46e5] opacity-30 blur-[120px]" />
        <div className="ai-aurora absolute bottom-[-180px] left-1/3 h-[340px] w-[520px] rounded-full bg-[#06b6d4] opacity-20 blur-[120px]" />
        <div className="ai-grid absolute inset-0" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />
      </div>

      <div className="mx-auto flex max-w-4xl flex-col gap-7">
        <div className="text-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold tracking-wide text-emerald-200 backdrop-blur">
            <SparkIcon className="h-3.5 w-3.5 text-emerald-300" />
            AI Store Intelligence
            <span className="flex items-center gap-1.5 border-l border-white/15 pl-2 text-[11px] font-medium text-white/70">
              <span className="ai-pulse h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Live
            </span>
          </p>
          <h1 className="mt-4 text-[30px] font-semibold leading-[1.1] tracking-tight md:text-5xl">
            Is this store{" "}
            <span className="ai-shimmer bg-gradient-to-r from-emerald-300 via-cyan-300 via-50% to-emerald-300 bg-clip-text text-transparent">worth promoting?</span>
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-white/70 md:text-base">
            Paste a store and the AI reads its terms, reviews, ad rules, products and the competitors already advertising it — every finding backed by a quoted source.
          </p>
          <ul className="mx-auto mt-4 flex max-w-2xl flex-wrap justify-center gap-1.5">
            {CAPABILITIES.map((c) => (
              <li key={c} className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-white/65">
                {c}
              </li>
            ))}
          </ul>
        </div>

        {/* Main check bar (glows in dark tone) */}
        <CheckForm initialQuery={prefill} tone="dark" />

        <form action="/intelligence/advertisers" className="mx-auto flex w-full max-w-2xl flex-col items-stretch gap-2 rounded-2xl border border-white/10 bg-white/[0.05] p-2 backdrop-blur sm:flex-row sm:items-center">
          <label htmlFor="advertiser-q" className="flex shrink-0 items-center gap-2 px-2 text-sm font-semibold text-white/85">
            <RadarIcon className="h-4 w-4 text-cyan-300" />
            Find an advertiser
          </label>
          <input
            id="advertiser-q"
            name="q"
            placeholder="Name (e.g. Zeerak Khan) or competitor website"
            className="h-10 w-full flex-1 rounded-xl border border-white/10 bg-black/20 px-3.5 text-sm text-white outline-none placeholder:text-white/40 focus:border-cyan-300/60 focus:ring-2 focus:ring-cyan-300/20"
          />
          <button type="submit" className="h-10 shrink-0 rounded-xl bg-white/10 px-4 text-sm font-semibold text-white ring-1 ring-white/15 transition-colors hover:bg-white/20">
            Search ads
          </button>
        </form>

        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              ["Stores analysed", stats.checked, "by the AI so far"],
              ["Worth promoting", stats.promote, "passed the checks"],
              ["Advertisers tracked", stats.advertisers, `${stats.watched} on your watchlist`],
              ["New competitor alerts", stats.newAlerts, stats.newAlerts ? "waiting for you" : "all caught up"],
            ] as const
          ).map(([label, value, sub]) => (
            <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 backdrop-blur">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-white/55">{label}</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums text-white">{value.toLocaleString()}</dd>
              <p className="text-[11px] text-white/45">{sub}</p>
            </div>
          ))}
        </dl>
      </div>
    </header>
  );
}

export function SparkIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden="true">
      <path d="M10 1.5l1.7 4.6 4.6 1.7-4.6 1.7L10 14.1 8.3 9.5 3.7 7.8l4.6-1.7L10 1.5zm5.5 10l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z" />
    </svg>
  );
}

function RadarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className={className} aria-hidden="true">
      <circle cx="10" cy="10" r="7.5" />
      <circle cx="10" cy="10" r="4" />
      <path d="M10 10l5-5" />
    </svg>
  );
}
