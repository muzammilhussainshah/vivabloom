import type { Metadata } from "next";
import { BackButton } from "@/components/ui";
import { Card, Pill, SectionHeader } from "@/components/intelligence/ui";
import { AdCopyWriter } from "@/components/intelligence/CompetitorControls";
import { getOpportunities, type Decision } from "@/lib/intelligence/competitors";
import { runLength, shortDay } from "@/lib/intelligence/adDates";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Opportunities · Store Checker" };

const DECISION: Record<Decision, { label: string; tone: "good" | "info" | "muted" | "bad" }> = {
  go: { label: "Go", tone: "good" },
  check: { label: "Check first", tone: "info" },
  wait: { label: "Wait", tone: "muted" },
  avoid: { label: "Avoid", tone: "bad" },
};

/**
 * "Follow the money": every store your saved competitors advertise, ranked.
 * Long-running live ads usually mean the store pays; your own Store Check and
 * ban signals decide Go / Check first / Wait / Avoid.
 */
export default async function OpportunitiesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const show = ((await searchParams).show ?? "all") as Decision | "all";
  const all = await getOpportunities();
  const counts = { go: 0, check: 0, wait: 0, avoid: 0 } as Record<Decision, number>;
  for (const o of all) counts[o.decision]++;
  const list = show === "all" ? all : all.filter((o) => o.decision === show);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-8 md:px-8 md:py-10">
      <BackButton href="/intelligence" label="Store Checker" />
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary">Opportunities</p>
        <h1 className="mt-1 text-2xl font-bold text-text md:text-3xl">Stores your competitors make money on</h1>
        <p className="mt-1 max-w-3xl text-sm text-text-muted">
          Built from every competitor you&apos;ve looked up. An ad that has run for months and is still live usually pays — that&apos;s their testing, free for you. Your Store Checker result and ban signals decide the call.
        </p>
      </header>

      <nav className="flex flex-wrap gap-2" aria-label="Filter by decision">
        {(["all", "go", "check", "wait", "avoid"] as const).map((k) => (
          <a
            key={k}
            href={k === "all" ? "/intelligence/opportunities" : `/intelligence/opportunities?show=${k}`}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${show === k ? "border-brand-primary bg-brand-primary text-white" : "border-border bg-white text-text hover:bg-surface"}`}
          >
            {k === "all" ? `All (${all.length})` : `${DECISION[k].label} (${counts[k]})`}
          </a>
        ))}
      </nav>

      <Card>
        <SectionHeader title={`${list.length} stores`} description="Sorted: Go first, then by how many competitors are live and how long they've run it." />
        {list.length === 0 ? (
          <p className="px-6 py-8 text-sm text-text-muted">Nothing here yet — open a few competitors on Advertiser lookup (and read their picture ads) to fill this list.</p>
        ) : (
          <ul className="divide-y divide-border">
            {list.map((o) => (
              <li key={o.key} className="grid gap-4 px-6 py-4 lg:grid-cols-[minmax(0,1fr)_280px]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill tone={DECISION[o.decision].tone}>{DECISION[o.decision].label}</Pill>
                    <span className="text-base font-semibold text-text">{o.brand}</span>
                    {o.banSignal ? <Pill tone="bad">Ban signal</Pill> : null}
                  </div>
                  <p className="mt-1 text-sm text-text">{o.reason}</p>
                  <p className="mt-1.5 text-xs tabular-nums text-text-muted">
                    {o.advertisers.length} competitor{o.advertisers.length === 1 ? "" : "s"} ({o.liveCount} live) · longest run {runLength(o.firstShown, o.lastShown) && o.longestRunDays ? `${o.longestRunDays} days` : "—"} · {shortDay(o.firstShown)} → {shortDay(o.lastShown)} · {o.ads} ads
                  </p>
                  <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {o.advertisers.slice(0, 6).map((a) => (
                      <a key={a.id} href={`/intelligence/advertisers/${a.id}`} className="text-text-muted hover:text-brand-primary hover:underline">
                        {a.live ? "● " : "○ "}
                        {a.name}
                      </a>
                    ))}
                  </p>
                  {o.headlines.length ? (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs font-semibold text-brand-primary">Their headlines that work ({o.headlines.length})</summary>
                      <ul className="mt-1.5 flex flex-col gap-1 text-xs">
                        {o.headlines.map((h) => (
                          <li key={h.text}>
                            {h.adUrl ? (
                              <a href={h.adUrl} target="_blank" rel="noopener noreferrer" className="text-text hover:text-brand-primary hover:underline">
                                “{h.text}”
                              </a>
                            ) : (
                              <span>“{h.text}”</span>
                            )}{" "}
                            <span className="text-text-muted">· ran {h.runDays} days · {h.advertiser}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </div>
                <div className="flex flex-col gap-2">
                  {o.check ? (
                    <a href={`/intelligence/${o.check.id}`} className="inline-flex h-9 items-center justify-center rounded-[10px] border border-border bg-white px-3 text-sm font-semibold text-text hover:bg-surface">
                      Open Store Check →
                    </a>
                  ) : (
                    <a href={`/intelligence?check=${encodeURIComponent(o.brand)}`} className="inline-flex h-9 items-center justify-center rounded-[10px] bg-brand-primary px-3 text-sm font-semibold text-white hover:bg-brand-primary-hover">
                      Check this store →
                    </a>
                  )}
                  <AdCopyWriter brand={o.brand} headlines={o.headlines.map((h) => h.text)} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
