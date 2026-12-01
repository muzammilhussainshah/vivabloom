/**
 * Shared "AI" look for the Store Checker lists — the same dark header strip,
 * sparkle, score ring and gradient hairline everywhere, so the checked-stores
 * list, Find new stores and Shortlist feel like one product.
 */

/** Dark table header with a shimmering top line (add the grid class). */
export const AI_TABLE_HEADER = "relative hidden items-center gap-4 border-b border-border bg-surface/70 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-text-muted md:grid";
/** Card frame: 1px emerald → cyan → indigo gradient border (wrap the white card with this). */
export const AI_FRAME = "rounded-2xl border border-border bg-white shadow-[0_1px_2px_rgba(16,24,20,0.04)]";
/** Table container. */
export const AI_TABLE = "overflow-hidden rounded-2xl border border-border bg-white shadow-[0_1px_2px_rgba(16,24,20,0.04)]";
/** Columns of the Opportunities table (store · AI call · competitors · running · actions). Lives here, not in a client file, so server pages can use it. */
export const OPP_GRID = "md:grid-cols-[minmax(0,1.8fr)_110px_minmax(0,1.1fr)_96px_250px]";
/** Row hover tint. */
export const AI_ROW_HOVER = "transition-colors hover:bg-surface/60";

export function AiHeaderLine() {
  return null;
}

/** Gradient bar on the row's left edge, shown on hover (the row needs `group/row relative`). */
export function AiRowAccent() {
  return null;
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
    <span className="text-xs text-text-muted">· {children}</span>
  );
}
