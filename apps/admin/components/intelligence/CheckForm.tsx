"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { RESEARCH_COUNTRIES } from "@monocoupon/validation";
import { Select, Spinner } from "@/components/ui/client";
import { SearchIcon } from "@/components/ui";

/** The "paste a store" search bar on the Store Checker home page: one control — input, market, button. */
export function CheckForm({ initialQuery, tone = "light" }: { initialQuery?: string; tone?: "light" | "dark" | "hero" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const query = String(data.get("query") ?? "").trim();
    if (query.length < 2) {
      setError("Paste a store link or type a brand name.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/intelligence/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, country: String(data.get("country") || "us") }),
      });
      const json = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !json.id) throw new Error(json.error ?? "Could not start the check.");
      router.push(`/intelligence/${json.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the check.");
      setBusy(false);
    }
  }

  const dark = tone === "dark";
  const hero = tone === "hero";
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2.5">
      <div className="relative">
      <div
        className={`relative flex flex-col gap-2 rounded-2xl p-1.5 transition-all md:flex-row md:items-center md:gap-0 ${
          dark
            ? "border border-white/12 bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_12px_32px_-16px_rgba(0,0,0,0.6)] focus-within:border-emerald-400/50 focus-within:bg-white/[0.08] focus-within:ring-4 focus-within:ring-emerald-400/10"
            : hero
              ? "border border-slate-200 bg-white shadow-[0_12px_32px_-14px_rgba(31,111,92,0.30)] duration-300 focus-within:border-brand-primary/40 focus-within:shadow-[0_0_0_6px_rgba(31,111,92,0.08),0_18px_44px_-16px_rgba(31,111,92,0.45)]"
              : "border border-border bg-white p-2 shadow-[0_1px_2px_rgba(16,24,20,0.05),0_8px_24px_-12px_rgba(16,24,20,0.12)] focus-within:border-brand-primary/50 focus-within:ring-4 focus-within:ring-brand-primary/10"
        }`}
      >
        <label className="relative flex min-w-0 flex-1 items-center">
          <span className="sr-only">Store link or brand name</span>
          <SearchIcon className={`pointer-events-none absolute left-3.5 h-5 w-5 ${dark ? "text-white/45" : hero ? "text-slate-400" : "text-text-muted"}`} />
          <input
            ref={inputRef}
            name="query"
            defaultValue={initialQuery}
            autoFocus
            autoComplete="off"
            placeholder={tone !== "light" ? "Store link or brand, e.g. kittyspout.com" : "Paste a store link or type a brand — e.g. kittyspout.com"}
            className={`h-12 w-full rounded-xl border-0 bg-transparent pl-11 pr-3 text-[15px] focus:outline-none focus:ring-0 focus-visible:outline-none ${dark ? "text-white caret-emerald-300 placeholder:text-white/40" : hero ? "text-slate-900 caret-brand-primary placeholder:text-slate-400" : "text-text placeholder:text-text-muted/70"}`}
            style={{ boxShadow: "none", outline: "none" }}
            disabled={busy}
          />
        </label>
        <span className={`hidden h-7 w-px md:block ${dark ? "bg-white/12" : hero ? "bg-slate-200" : "bg-border"}`} aria-hidden="true" />
        <div className="flex gap-2 md:pl-2">
          <div className="min-w-0 flex-1 md:w-48 md:flex-none">
            <Select
              name="country"
              defaultValue="us"
              aria-label="Market for prices"
              className={
                dark
                  ? "h-12 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm font-medium text-white/90 hover:bg-white/[0.08] md:border-transparent md:bg-transparent"
                  : hero
                    ? "h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 md:border-transparent md:bg-transparent"
                    : "h-12 w-full rounded-xl border border-border bg-surface px-3 text-sm font-medium text-text hover:border-text-muted/40 md:border-transparent md:bg-transparent md:hover:bg-surface"
              }
            >
              {RESEARCH_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <button
            type="submit"
            disabled={busy}
            className={`inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition-colors disabled:opacity-70 md:px-6 ${
              dark ? "bg-emerald-400 text-[#06231b] hover:bg-emerald-300" : hero ? "ai-sheen relative overflow-hidden bg-brand-primary text-white shadow-md shadow-brand-primary/25 hover:bg-brand-primary-hover hover:shadow-lg hover:shadow-brand-primary/30" : "bg-brand-primary text-white shadow-sm shadow-brand-primary/30 hover:bg-brand-primary-hover"
            }`}
          >
            {busy ? (
              <>
                <Spinner className="h-5 w-5" />
                Starting…
              </>
            ) : (
              <>
                <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                  <path d="M10 1.5l1.7 4.6 4.6 1.7-4.6 1.7L10 14.1 8.3 9.5 3.7 7.8l4.6-1.7L10 1.5zm5.5 10l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z" />
                </svg>
                Check store
              </>
            )}
          </button>
        </div>
      </div>
      </div>
      {error ? (
        <p className={`text-center text-sm font-medium ${tone === "dark" ? "text-red-300" : "text-red-600"}`} role="alert">
          {error}
        </p>
      ) : (
        hero ? (
          <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs">
            <span className="text-slate-400">Try</span>
            {["kittyspout.com", "Transparent Labs", "ekster.com"].map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => {
                  if (inputRef.current) {
                    inputRef.current.value = ex;
                    inputRef.current.focus();
                  }
                }}
                className="rounded-full bg-white/80 px-2.5 py-1 font-medium text-slate-600 ring-1 ring-slate-200 transition-all hover:-translate-y-px hover:text-brand-primary hover:ring-brand-primary/40"
              >
                {ex}
              </button>
            ))}
            <span className="ml-1 text-slate-400">· affiliate &amp; Google Ads links work too</span>
          </div>
        ) : (
          <p className={`text-center text-xs ${tone === "dark" ? "text-white/50" : "text-text-muted"}`}>Affiliate and Google Ads links work too — tracking is removed and used to detect the affiliate network.</p>
        )
      )}
    </form>
  );
}

