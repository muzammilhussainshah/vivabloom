"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui/client";

/**
 * Loads several advertiser profiles one after another (each ~10 s), then
 * refreshes the page. Runs on mount, or — with `button` — when clicked.
 */
export function LoadProfiles({ ids, button }: { ids: string[]; button?: string }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [running, setRunning] = useState(!button);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    if (!running || started.current || ids.length === 0) return;
    started.current = true;
    void (async () => {
      for (const id of ids) {
        const res = await fetch(`/api/intelligence/advertisers/${id}`, { method: "POST" }).catch(() => null);
        if (!res?.ok) setFailed((n) => n + 1);
        setDone((n) => n + 1);
      }
      start(() => router.refresh());
      started.current = false;
      setRunning(false);
      setDone(0);
    })();
  }, [ids, router, running]);

  if (button && !running) {
    return (
      <button type="button" onClick={() => setRunning(true)} className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-border bg-white px-3 text-sm font-semibold text-text hover:bg-surface" data-print-hide>
        {button}
      </button>
    );
  }
  return (
    <div className={`flex items-center gap-3 text-sm text-text-muted ${button ? "" : "px-6 py-5"}`} role="status">
      <Spinner className="h-4 w-4 text-brand-primary" />
      Reading their ads — account {Math.min(done + 1, ids.length)} of {ids.length} (about 10 seconds each)…
      {failed ? <span className="text-red-700">{failed} could not be loaded</span> : null}
    </div>
  );
}
