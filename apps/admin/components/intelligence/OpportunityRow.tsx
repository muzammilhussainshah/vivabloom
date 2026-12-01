"use client";

import { useState } from "react";
import Link from "next/link";
import { Spinner } from "@/components/ui/client";
import { refreshUsage } from "@/components/UsageDock";
import type { Decision, Opportunity } from "@/lib/intelligence/competitors";
import { OPP_GRID } from "./aiStyle";
import { StartCheckButton } from "./StartCheckButton";
import { StoreLogo } from "./StoreLogo";


const DECISION: Record<Decision, { label: string; cls: string }> = {
  go: { label: "Go", cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  check: { label: "Check first", cls: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  wait: { label: "Wait", cls: "bg-slate-100 text-slate-600 ring-slate-500/15" },
  avoid: { label: "Avoid", cls: "bg-red-50 text-red-700 ring-red-600/20" },
};

/** One store on the Opportunities list: decision, competitors, run length, actions; headlines and AI ad copy open below. */
export function OpportunityRow({ o, index }: { o: Opportunity; index: number }) {
  const [open, setOpen] = useState<"headlines" | "copy" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copy, setCopy] = useState<{ headlines: string[]; descriptions: string[] } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const d = DECISION[o.decision];
  // Name/logo open the store: its report when checked, else its website, else a Google search for it.
  const storeHref = o.check ? `/intelligence/${o.check.id}` : o.domain ? `https://${o.domain}` : `https://www.google.com/search?q=${encodeURIComponent(`${o.brand} official site`)}`;
  const external = !o.check;
  const storeTitle = o.check ? `Open the ${o.brand} report` : o.domain ? `Open ${o.domain}` : `Search Google for ${o.brand}`;

  async function writeCopy() {
    setOpen("copy");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/intelligence/opportunities/adcopy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brand: o.brand, headlines: o.headlines.map((h) => h.text) }) });
      const json = (await res.json().catch(() => ({}))) as { headlines?: string[]; descriptions?: string[]; error?: string };
      if (!res.ok || !json.headlines) throw new Error(json.error ?? "Could not write the ad copy.");
      setCopy({ headlines: json.headlines, descriptions: json.descriptions ?? [] });
      refreshUsage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not write the ad copy.");
    } finally {
      setBusy(false);
    }
  }
  function copyText(t: string) {
    void navigator.clipboard?.writeText(t);
    setCopied(t);
    setTimeout(() => setCopied(null), 1200);
  }

  return (
    <li className="ai-rise" style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }}>
      <div className={`grid items-center gap-x-5 gap-y-2 px-5 py-4 transition-colors hover:bg-surface/60 ${OPP_GRID}`}>
        <div className="flex min-w-0 items-start gap-3">
          <a href={storeHref} target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined} title={storeTitle} className="mt-0.5 shrink-0 transition-transform hover:scale-105">
            <StoreLogo src={o.check?.logo ?? null} domain={o.domain ?? ""} name={o.brand} size="sm" />
          </a>
          <div className="min-w-0">
            <p className="flex items-center gap-2">
              <a href={storeHref} target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined} title={storeTitle} className="truncate font-semibold text-text hover:text-brand-primary hover:underline">
                {o.brand}
              </a>
              {o.domain && !o.check ? <span className="truncate text-xs text-text-muted">{o.domain}</span> : null}
              {o.banSignal ? <span className="rounded-md bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-red-700">Ban signal</span> : null}
            </p>
            <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-text-muted">{o.reason}</p>
          </div>
        </div>

        <div>
          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${d.cls}`}>{d.label}</span>
        </div>

        <div className="min-w-0">
          <p className="text-sm font-medium tabular-nums text-text">
            {o.advertisers.length} <span className="font-normal text-text-muted">· {o.liveCount} live</span>
          </p>
          <p className="truncate text-xs text-text-muted">{o.advertisers.map((a) => a.name).join(", ")}</p>
        </div>

        <div>
          <p className="text-sm font-semibold tabular-nums text-text">{o.longestRunDays ? `${o.longestRunDays} d` : "—"}</p>
          <p className="text-xs text-text-muted">longest run</p>
        </div>

        <div className="flex items-center gap-2 md:justify-end">
          {o.check ? (
            <Link href={`/intelligence/${o.check.id}`} className="inline-flex h-8 items-center whitespace-nowrap rounded-lg border border-border bg-white px-3 text-xs font-semibold text-text hover:bg-surface">
              Report →
            </Link>
          ) : (
            <StartCheckButton query={o.brand} />
          )}
          <button type="button" onClick={() => (copy || busy ? setOpen(open === "copy" ? null : "copy") : void writeCopy())} className={`inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold ring-1 ring-inset transition-colors ${open === "copy" ? "bg-brand-primary/10 text-brand-primary ring-brand-primary/30" : "bg-white text-text ring-border hover:bg-surface"}`}>
            {busy ? <Spinner className="h-3 w-3" /> : <span aria-hidden>✦</span>} Ad copy
          </button>
          {o.headlines.length ? (
            <button type="button" onClick={() => setOpen(open === "headlines" ? null : "headlines")} aria-expanded={open === "headlines"} title="Their headlines that work" className="grid h-8 w-8 place-items-center rounded-lg text-text-muted ring-1 ring-inset ring-border hover:bg-surface hover:text-text">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={`h-4 w-4 transition-transform ${open === "headlines" ? "rotate-180" : ""}`} aria-hidden="true">
                <path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ) : (
            <span className="w-8" />
          )}
        </div>
      </div>

      {open === "headlines" ? (
        <div className="border-t border-border bg-surface/50 px-5 py-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">Their headlines that work — longest-running first</p>
          <ul className="flex flex-col gap-1.5">
            {o.headlines.map((h) => (
              <li key={h.text} className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                {h.adUrl ? (
                  <a href={h.adUrl} target="_blank" rel="noopener noreferrer" className="text-text hover:text-brand-primary hover:underline">
                    “{h.text}”
                  </a>
                ) : (
                  <span className="text-text">“{h.text}”</span>
                )}
                <span className="text-xs tabular-nums text-text-muted">
                  ran {h.runDays} days · {h.advertiser}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {open === "copy" ? (
        <div className="border-t border-border bg-surface/50 px-5 py-3">
          {busy ? (
            <p className="flex items-center gap-2 text-sm text-text-muted">
              <Spinner className="h-4 w-4 text-brand-primary" /> Writing ad copy for {o.brand}…
            </p>
          ) : error ? (
            <p className="text-sm text-red-700">{error}</p>
          ) : copy ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">Headlines · max 30 · click to copy</p>
                <div className="flex flex-wrap gap-1.5">
                  {copy.headlines.map((h) => (
                    <button key={h} type="button" onClick={() => copyText(h)} className="rounded-lg bg-white px-2.5 py-1 text-left text-sm text-text ring-1 ring-border transition-colors hover:ring-brand-primary/50">
                      {copied === h ? "✓ Copied" : h} <span className="text-xs text-text-muted">{h.length}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">Descriptions · max 90</p>
                <div className="flex flex-col gap-1.5">
                  {copy.descriptions.map((t) => (
                    <button key={t} type="button" onClick={() => copyText(t)} className="rounded-lg bg-white px-2.5 py-1.5 text-left text-sm text-text ring-1 ring-border transition-colors hover:ring-brand-primary/50">
                      {copied === t ? "✓ Copied" : t} <span className="text-xs text-text-muted">{t.length}</span>
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => void writeCopy()} className="mt-2 text-xs font-semibold text-brand-primary hover:underline">
                  ↻ Write again
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
