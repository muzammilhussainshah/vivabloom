"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui/client";

/**
 * POSTs to an API route that loads data and saves it, then refreshes the page.
 * `auto` runs it once on mount (for pages that open before the data exists).
 */
export function ApiLoadButton({
  endpoint,
  label,
  busyLabel,
  variant = "primary",
  auto = false,
}: {
  endpoint: string;
  label: string;
  busyLabel: string;
  variant?: "primary" | "secondary" | "link";
  auto?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(auto);
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  async function load() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(endpoint, { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not load the data.");
      start(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the data.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!auto || started.current) return;
    started.current = true;
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on mount
  }, [auto]);

  const cls =
    variant === "link"
      ? "inline-flex items-center gap-1.5 font-semibold text-brand-primary hover:underline disabled:opacity-60"
      : variant === "secondary"
        ? "inline-flex h-9 items-center gap-2 rounded-[10px] border border-border bg-white px-3 text-sm font-semibold text-text hover:bg-surface disabled:opacity-60"
        : "inline-flex h-10 items-center gap-2 rounded-[10px] bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60";

  return (
    <span className="inline-flex flex-col items-start gap-2" data-print-hide>
      <button type="button" onClick={() => void load()} disabled={busy} className={cls}>
        {busy ? <Spinner className={variant === "link" ? "h-3 w-3" : "h-4 w-4"} /> : null}
        {busy ? busyLabel : label}
      </button>
      {error ? (
        <span className="max-w-xl rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}
