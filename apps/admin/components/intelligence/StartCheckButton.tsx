"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui/client";
import { useDialogs } from "@/components/ui/Dialogs";

/** "CAL BAK" → "calbak.com" — only a suggestion the admin confirms. */
function guessDomain(name: string): string {
  const stem = name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
  return stem ? `${stem}.com` : "";
}

/**
 * Starts a Store Check right away for a store name (the check finds the
 * website itself) and opens its report. When the website can't be found from
 * the name, asks for the store's link in a dialog — pre-filled with a guess —
 * and starts the check with that instead.
 */
export function StartCheckButton({ query, label = "Check store", className }: { query: string; label?: string; className?: string }) {
  const router = useRouter();
  const { prompt } = useDialogs();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function startWith(q: string): Promise<{ id?: string; error?: string; ok: boolean }> {
    const res = await fetch("/api/intelligence/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: q, country: "us" }) });
    const json = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
    return { ...json, ok: res.ok && Boolean(json.id) };
  }

  async function start() {
    setBusy(true);
    setError(null);
    try {
      let r = await startWith(query);
      if (!r.ok && /website|link/i.test(r.error ?? "")) {
        const link = await prompt({
          title: `Where is ${query}'s website?`,
          message: `The AI couldn't find ${query}'s official website from its name alone. Paste the store's link (or correct the guess) and the check starts right away.`,
          label: "Store website",
          placeholder: "e.g. calbak.com",
          initialValue: guessDomain(query),
          confirmLabel: "Check store",
        });
        if (!link?.trim()) {
          setBusy(false);
          return;
        }
        r = await startWith(link.trim());
      }
      if (!r.ok || !r.id) throw new Error(r.error ?? "Could not start the check.");
      router.push(`/intelligence/${r.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the check.");
      setBusy(false);
    }
  }

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={() => void start()}
        disabled={busy}
        title={error ?? `Start an AI Store Check for ${query}`}
        className={
          className ??
          "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-brand-primary px-3 text-xs font-semibold text-white transition-colors hover:bg-brand-primary-hover disabled:opacity-70"
        }
      >
        {busy ? <Spinner className="h-3 w-3" /> : null}
        {busy ? "Starting…" : label}
      </button>
      {/* Errors float under the button so the row layout doesn't break. */}
      {error ? (
        <span role="alert" className="absolute right-0 top-full z-20 mt-1 w-64 rounded-lg border border-red-200 bg-white px-3 py-2 text-left text-xs text-red-700 shadow-lg">
          {error}
        </span>
      ) : null}
    </span>
  );
}
