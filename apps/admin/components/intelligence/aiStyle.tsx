/**
 * Shared "AI" look for the Store Checker lists — the same dark header strip,
 * sparkle, score ring and gradient hairline everywhere, so the checked-stores
 * list, Find new stores and Shortlist feel like one product.
 */

/** Dark table header with a shimmering top line (add the grid class). */
export const AI_TABLE_HEADER = "relative hidden items-center gap-4 bg-[#06120e] px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/60 md:grid";
/** Card frame: 1px emerald → cyan → indigo gradient border (wrap the white card with this). */
export const AI_FRAME = "rounded-2xl bg-gradient-to-r from-emerald-400/50 via-cyan-400/40 to-indigo-400/50 p-px shadow-[0_8px_24px_-14px_rgba(6,18,14,0.35)]";
/** Table container. */
export const AI_TABLE = "overflow-hidden rounded-2xl border border-border bg-white shadow-[0_1px_2px_rgba(16,24,20,0.04),0_12px_32px_-16px_rgba(6,18,14,0.25)]";
/** Row hover tint. */
export const AI_ROW_HOVER = "transition-colors hover:bg-gradient-to-r hover:from-emerald-50/70 hover:to-transparent";

export function AiHeaderLine() {
  return <span aria-hidden="true" className="ai-shimmer absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-300/80 to-transparent" />;
}

/** Gradient bar on the row's left edge, shown on hover (the row needs `group/row relative`). */
export function AiRowAccent() {
  return <span aria-hidden="true" className="pointer-events-none absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-gradient-to-b from-emerald-400 via-cyan-400 to-indigo-400 opacity-0 transition-opacity group-hover/row:opacity-100" />;
}

export function Spark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden="true">
      <path d="M10 1.5l1.7 4.6 4.6 1.7-4.6 1.7L10 14.1 8.3 9.5 3.7 7.8l4.6-1.7L10 1.5zm5.5 10l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z" />
    </svg>
  );
}

/** Small radial score gauge (0–100) in the given ring colour. */
export function ScoreRing({ value, color, textClass, title }: { value: number; color: string; textClass: string; title?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(${color} ${pct * 3.6}deg, #e8ecea 0deg)` }} title={title}>
      <span className={`grid h-[34px] w-[34px] place-items-center rounded-full bg-white text-sm font-bold tabular-nums ${textClass}`}>{value}</span>
    </span>
  );
}

/** Small "✦ AI-ranked …" badge. */
export function AiBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-emerald-50 to-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/70">
      <Spark className="h-3 w-3" /> {children}
    </span>
  );
}
