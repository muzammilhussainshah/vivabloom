"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui/client";
import { refreshUsage } from "@/components/UsageDock";

/**
 * "Read picture ads with AI": for each advertiser account, calls the vision
 * route until all its picture ads are read, Groq's limit is hit, or a call
 * makes no progress. The page refreshes after every call so stores appear as
 * they are found.
 */
export function ReadPictureAds({ accounts }: { accounts: { id: string; unread: number }[] }) {
  const router = useRouter();
  const [, start] = useTransition();
  const total = accounts.reduce((n, a) => n + a.unread, 0);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(total);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function run() {
    setBusy(true);
    setNote(null);
    let leftTotal = total;
    setLeft(leftTotal);
    try {
      for (const account of accounts) {
        let last = account.unread;
        for (let round = 0; round < 40 && last > 0; round++) {
          const res = await fetch(`/api/intelligence/advertisers/${account.id}/vision`, { method: "POST" });
          const json = (await res.json().catch(() => ({}))) as { remaining?: number; stopped?: string | null; error?: string };
          if (!res.ok) throw new Error(json.error ?? "Could not read the ads.");
          refreshUsage();
          start(() => router.refresh());
          const remaining = json.remaining ?? 0;
          leftTotal -= Math.max(0, last - remaining);
          setLeft(Math.max(0, leftTotal));
          if (json.stopped) throw new Error(json.stopped);
          if (remaining >= last) break; // no progress this round
          last = remaining;
        }
      }
      setNote(leftTotal > 0 ? { ok: false, text: `${leftTotal} picture ads couldn't be read — click again to retry.` } : { ok: true, text: "All picture ads read." });
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : "Could not read the ads." });
    } finally {
      setBusy(false);
      start(() => router.refresh());
    }
  }

  if (total === 0 && !busy && !note) return null;
  return (
    <span className="inline-flex flex-col items-start gap-1.5" data-print-hide>
      {total > 0 || busy ? (
        <button
          type="button"
          onClick={() => void run()}
          disabled={busy}
          className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-brand-primary px-3.5 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-70"
          title="Reads the picture-only ads with AI (Groq vision, about 200 tokens per ad)"
        >
          {busy ? <Spinner className="h-4 w-4" /> : <span aria-hidden>✦</span>}
          {busy ? `Reading picture ads… ${left} left` : `Read ${total} picture ad${total === 1 ? "" : "s"} with AI`}
        </button>
      ) : null}
      {note ? <span className={`text-xs ${note.ok ? "text-emerald-700" : "text-red-700"}`}>{note.text}</span> : null}
    </span>
  );
}
