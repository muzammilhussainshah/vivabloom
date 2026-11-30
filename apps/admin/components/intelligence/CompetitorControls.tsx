"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui/client";
import { refreshUsage } from "@/components/UsageDock";

const secondary = "inline-flex h-9 items-center gap-2 rounded-[10px] border border-border bg-white px-3 text-sm font-semibold text-text hover:bg-surface disabled:opacity-60";
const primary = "inline-flex h-9 items-center gap-2 rounded-[10px] bg-brand-primary px-3.5 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60";

/** ★ Watch / Watching — adds the advertiser account(s) to the competitor watchlist. */
export function WatchButton({ ids, watching }: { ids: string[]; watching: boolean }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [on, setOn] = useState(watching);
  const [busy, setBusy] = useState(false);
  async function toggle() {
    setBusy(true);
    const res = await fetch("/api/intelligence/competitors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, watch: !on }) }).catch(() => null);
    if (res?.ok) {
      setOn(!on);
      start(() => router.refresh());
    }
    setBusy(false);
  }
  return (
    <button type="button" onClick={() => void toggle()} disabled={busy} className={on ? `${secondary} border-amber-300 bg-amber-50 text-amber-900` : secondary} data-print-hide title={on ? "Stop watching this competitor" : "Watch: get alerts when they start or stop a store"}>
      <span aria-hidden>{on ? "★" : "☆"}</span>
      {on ? "Watching" : "Watch competitor"}
    </button>
  );
}

/**
 * Scans the watched competitors one by one (with a pause between them so
 * Google isn't flooded), then looks for ban signals. Runs on its own when the
 * last scan is older than a day (`auto`).
 */
export function CompetitorScanner({ ids, auto }: { ids: string[]; auto: boolean }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const started = useRef(false);

  async function run() {
    if (!ids.length) return;
    setBusy(true);
    setNote(null);
    setDone(0);
    let started_ = 0;
    let stopped = 0;
    let failed = 0;
    for (const [i, id] of ids.entries()) {
      const res = await fetch("/api/intelligence/competitors/scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ advertiserId: id }) }).catch(() => null);
      const json = (await res?.json().catch(() => ({}))) as { started?: number; stopped?: number; error?: string } | undefined;
      if (!res?.ok) {
        failed++;
        // Google is blocking — stop instead of hammering it.
        if (json?.error && /paused|limiting|429/i.test(json.error)) {
          setNote({ ok: false, text: json.error });
          break;
        }
      } else {
        started_ += json?.started ?? 0;
        stopped += json?.stopped ?? 0;
      }
      setDone(i + 1);
      refreshUsage();
      start(() => router.refresh());
      if (i < ids.length - 1) await new Promise((r) => setTimeout(r, 8_000));
    }
    await fetch("/api/intelligence/competitors/scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ finish: true }) }).catch(() => null);
    setNote((n) => n ?? { ok: failed === 0, text: `Scan finished: ${started_} new store${started_ === 1 ? "" : "s"}, ${stopped} stopped${failed ? `, ${failed} competitor${failed === 1 ? "" : "s"} couldn't be read` : ""}.` });
    setBusy(false);
    start(() => router.refresh());
  }

  useEffect(() => {
    if (!auto || started.current || !ids.length) return;
    started.current = true;
    const t = setTimeout(() => void run(), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on mount
  }, [auto]);

  return (
    <span className="inline-flex flex-col items-end gap-1.5" data-print-hide>
      <button type="button" onClick={() => void run()} disabled={busy || !ids.length} className={primary}>
        {busy ? <Spinner className="h-4 w-4" /> : <span aria-hidden>↻</span>}
        {busy ? `Scanning ${Math.min(done + 1, ids.length)} of ${ids.length}…` : "Scan competitors now"}
      </button>
      {note ? <span className={`max-w-sm text-right text-xs ${note.ok ? "text-emerald-700" : "text-red-700"}`}>{note.text}</span> : null}
    </span>
  );
}

export function MarkAlertsSeen() {
  const router = useRouter();
  const [, start] = useTransition();
  return (
    <button
      type="button"
      className="text-xs font-semibold text-brand-primary hover:underline"
      onClick={() => void fetch("/api/intelligence/competitors/alerts", { method: "POST" }).then(() => start(() => router.refresh()))}
    >
      Mark all as seen
    </button>
  );
}

/** "Write my ad copy": AI headlines/descriptions for this store, learning from competitors' long-running headlines. */
export function AdCopyWriter({ brand, headlines }: { brand: string; headlines: string[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copy, setCopy] = useState<{ headlines: string[]; descriptions: string[] } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function write() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/intelligence/opportunities/adcopy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brand, headlines }) });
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
    <div className="flex flex-col gap-2">
      <button type="button" onClick={() => void write()} disabled={busy} className={secondary}>
        {busy ? <Spinner className="h-4 w-4" /> : <span aria-hidden>✦</span>}
        {busy ? "Writing…" : copy ? "Write again" : "Write my ad copy"}
      </button>
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
      {copy ? (
        <div className="rounded-xl border border-border bg-surface/60 p-3 text-xs">
          <p className="mb-1.5 font-semibold text-text">Headlines (≤30) — click to copy</p>
          <div className="flex flex-wrap gap-1.5">
            {copy.headlines.map((h) => (
              <button key={h} type="button" onClick={() => copyText(h)} className="rounded-md bg-white px-2 py-1 text-left text-text ring-1 ring-border hover:ring-brand-primary">
                {copied === h ? "✓ Copied" : h} <span className="text-text-muted">{h.length}</span>
              </button>
            ))}
          </div>
          {copy.descriptions.length ? (
            <>
              <p className="mb-1.5 mt-3 font-semibold text-text">Descriptions (≤90)</p>
              <div className="flex flex-col gap-1.5">
                {copy.descriptions.map((d) => (
                  <button key={d} type="button" onClick={() => copyText(d)} className="rounded-md bg-white px-2 py-1 text-left text-text ring-1 ring-border hover:ring-brand-primary">
                    {copied === d ? "✓ Copied" : d} <span className="text-text-muted">{d.length}</span>
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
