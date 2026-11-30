"use client";

import { useState, useTransition } from "react";
import { updateAiKeySet, type ActionState } from "./actions";
import { refreshUsage } from "@/components/UsageDock";

export interface KeySetOption {
  id: string;
  label: string;
  groq: boolean;
  tavily: boolean;
}

/** Pick which account's free API keys (Groq + Tavily) the whole admin uses. */
export function KeySetForm({ sets, active }: { sets: KeySetOption[]; active: string }) {
  const [selected, setSelected] = useState(active);
  const [state, setState] = useState<ActionState>(undefined);
  const [isPending, startTransition] = useTransition();
  // Submitted by hand (not a form action) so React doesn't reset the radios after saving.
  function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      setState(await updateAiKeySet(undefined, fd));
      refreshUsage();
    });
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3 rounded-base border border-border p-4">
      <div>
        <h2 className="text-base font-semibold">API keys</h2>
        <p className="mt-0.5 text-sm text-text-muted">
          Which account&apos;s free keys every AI job and web search uses. When one account&apos;s daily limits run out, switch to the other — it takes effect right away.
        </p>
      </div>
      <div className="grid gap-2" role="radiogroup" aria-label="API key set">
        {sets.map((s) => {
          const on = selected === s.id;
          const ready = s.groq && s.tavily;
          return (
            <label
              key={s.id}
              className={`flex cursor-pointer flex-col gap-2 rounded-lg border p-3 transition-colors ${on ? "border-brand-primary bg-brand-primary/5 ring-2 ring-brand-primary/15" : "border-border hover:bg-surface"}`}
            >
              <span className="flex items-center gap-2">
                <input type="radio" name="keySet" value={s.id} checked={on} onChange={() => setSelected(s.id)} className="accent-[var(--brand-primary)]" />
                <span className="min-w-0 break-all text-sm font-semibold">{s.label}</span>
                {s.id === active ? <span className="ml-auto shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">In use</span> : null}
              </span>
              <span className="flex gap-3 pl-6 text-xs">
                <span className={s.groq ? "text-emerald-700" : "text-red-700"}>{s.groq ? "✓" : "✕"} Groq</span>
                <span className={s.tavily ? "text-emerald-700" : "text-red-700"}>{s.tavily ? "✓" : "✕"} Tavily</span>
              </span>
              {!ready ? <span className="pl-6 text-[11px] text-text-muted">Missing keys fall back to GROQ_API_KEY / TAVILY_API_KEY.</span> : null}
            </label>
          );
        })}
      </div>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={isPending || selected === active}
          className="h-9 rounded-[10px] bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-50"
        >
          {isPending ? "Switching…" : "Use these keys"}
        </button>
        {state?.error ? <span className="text-sm text-red-700">{state.error}</span> : null}
        {state?.success && !isPending ? <span className="text-sm text-emerald-700">Switched.</span> : null}
      </div>
    </form>
  );
}
