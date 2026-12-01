"use client";

import { useState } from "react";
import { CheckForm } from "@/components/intelligence/CheckForm";

/** One search with two modes: check a store, or find a Google Ads advertiser (light hero). */
export function HeroSearch({ prefill }: { prefill?: string }) {
  const [mode, setMode] = useState<"store" | "advertiser">("store");
  return (
    <div className="flex flex-col gap-3">
      <div className="relative inline-grid grid-cols-2 self-center rounded-xl bg-slate-100/90 p-1 text-sm ring-1 ring-slate-200/70" role="tablist" aria-label="Search for">
        {/* sliding highlight */}
        <span
          aria-hidden="true"
          className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-lg bg-white shadow-sm ring-1 ring-slate-200/80 transition-transform duration-300 ease-out ${mode === "advertiser" ? "translate-x-full" : ""}`}
        />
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
            className={`relative z-10 whitespace-nowrap rounded-lg px-4 py-1.5 font-medium transition-colors duration-300 ${mode === key ? "text-brand-primary" : "text-slate-500 hover:text-slate-700"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "store" ? (
        <CheckForm initialQuery={prefill} tone="hero" />
      ) : (
        <form action="/intelligence/advertisers" className="ai-fade-up flex flex-col gap-2.5">
          <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_32px_-14px_rgba(31,111,92,0.30)] transition-all duration-300 focus-within:border-brand-primary/40 focus-within:shadow-[0_0_0_6px_rgba(31,111,92,0.08),0_18px_44px_-16px_rgba(31,111,92,0.45)] md:flex-row md:items-center">
            <input
              name="q"
              autoFocus
              autoComplete="off"
              placeholder="Advertiser name (e.g. Zeerak Khan) or a competitor's website"
              className="h-12 min-w-0 flex-1 rounded-xl border-0 bg-transparent px-4 text-[15px] text-slate-900 caret-brand-primary placeholder:text-slate-400"
              // The outer bar shows the focus ring; the global outline would draw a second box inside it.
              style={{ boxShadow: "none", outline: "none" }}
            />
            <button type="submit" className="ai-sheen relative inline-flex h-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand-primary px-6 text-[15px] font-semibold text-white shadow-md shadow-brand-primary/25 transition-all hover:bg-brand-primary-hover hover:shadow-lg hover:shadow-brand-primary/30">
              Search ads
            </button>
          </div>
          <p className="text-center text-xs text-slate-400">Searches Google&apos;s public ad library — see who advertises, since when, and for which stores.</p>
        </form>
      )}
    </div>
  );
}
