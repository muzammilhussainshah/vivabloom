"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui/client";

/**
 * Starts a Store Check right away for a store name or link (the check finds
 * the website itself) and opens its report — no copy-paste into the search.
 */
export function StartCheckButton({ query, label = "Check store", className }: { query: string; label?: string; className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/intelligence/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, country: "us" }) });
      const json = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok || !json.id) throw new Error(json.error ?? "Could not start the check.");
      router.push(`/intelligence/${json.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the check.");
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void start()}
        disabled={busy}
        title={`Start an AI Store Check for ${query}`}
        className={
          className ??
          "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-brand-primary px-3 text-xs font-semibold text-white transition-colors hover:bg-brand-primary-hover disabled:opacity-70"
        }
      >
        {busy ? <Spinner className="h-3 w-3" /> : null}
        {busy ? "Starting…" : label}
      </button>
      {error ? <span className="max-w-[220px] text-right text-[11px] text-red-700">{error}</span> : null}
    </span>
  );
}
