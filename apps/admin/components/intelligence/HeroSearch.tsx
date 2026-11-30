"use client";

import { useState } from "react";
import { CheckForm } from "@/components/intelligence/CheckForm";

/** One search with two modes: check a store, or find a Google Ads advertiser. */
export function HeroSearch({ prefill }: { prefill?: string }) {
  const [mode, setMode] = useState<"store" | "advertiser">("store");
  return (
    <div className="flex flex-col gap-3">
      <div className="inline-flex self-center rounded-lg bg-white/[0.07] p-0.5 text-sm ring-1 ring-white/10" role="tablist" aria-label="Search for">
        {(
          [
            ["store", "Check a store"],
            ["advertiser", "Find an advertiser"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={mode === key}
            onClick={() => setMode(key)}
            className={`rounded-md px-3.5 py-1.5 font-medium transition-colors ${mode === key ? "bg-white text-[#0b1f19] shadow-sm" : "text-white/70 hover:text-white"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "store" ? (
        <CheckForm initialQuery={prefill} tone="dark" />
      ) : (
        <form action="/intelligence/advertisers" className="flex flex-col gap-2.5">
          <div className="flex flex-col gap-2 rounded-2xl border border-border bg-white p-2 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.4)] md:flex-row md:items-center">
            <input
              name="q"
              autoFocus
              autoComplete="off"
              placeholder="Advertiser name (e.g. Zeerak Khan) or a competitor's website"
              className="h-12 min-w-0 flex-1 rounded-xl border-0 bg-transparent px-4 text-[15px] text-text placeholder:text-text-muted/70 focus:outline-none"
            />
            <button type="submit" className="inline-flex h-12 shrink-0 items-center justify-center rounded-xl bg-brand-primary px-6 text-[15px] font-semibold text-white hover:bg-brand-primary-hover">
              Search ads
            </button>
          </div>
          <p className="text-center text-xs text-white/50">Searches Google&apos;s public ad library — see who advertises, since when, and for which stores.</p>
        </form>
      )}
    </div>
  );
}
