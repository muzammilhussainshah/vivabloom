import type { ReactNode } from "react";
import { CompetitorAlert, connectToDatabase, StoreCheck } from "@monocoupon/db";
import { PageShell } from "@/components/ui";
import { countShortlist } from "@/lib/intelligence/discover";
import { AiTabs, type AiTabKey } from "./AiTabs";

/** Tab counts for the Store Checker navigation, shared by every Store Checker page. */
export async function getIntelTabCounts() {
  await connectToDatabase();
  const [checks, shortlist, alerts] = await Promise.all([
    StoreCheck.find({}, "archived score.bottomLine.tone").limit(1000).lean(),
    countShortlist().catch(() => 0),
    CompetitorAlert.countDocuments({ seen: false }).catch(() => 0),
  ]);
  let promote = 0;
  let avoid = 0;
  let archived = 0;
  for (const c of checks as unknown as { archived?: boolean; score?: { bottomLine?: { tone?: string } } | null }[]) {
    if (c.archived) archived++;
    else if (c.score?.bottomLine?.tone === "bad") avoid++;
    else promote++;
  }
  return { promote, avoid, archived, shortlist, alerts };
}

/**
 * The one frame every Store Checker page uses: same width, the same soft mint
 * header (compact), and the same tab bar — so moving between Store Checker,
 * Opportunities, Competitors and advertiser pages feels like one product.
 */
export async function IntelFrame({
  active,
  eyebrow,
  title,
  description,
  actions,
  back,
  children,
}: {
  active: AiTabKey | null;
  /** Shown above the header, e.g. "Back to Transparent Labs report". */
  back?: { href: string; label: string };
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const counts = await getIntelTabCounts();
  return (
    <PageShell>
      {back ? (
        <a href={back.href} className="inline-flex w-fit items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-text-muted transition-colors hover:text-brand-primary">
          <span aria-hidden="true">←</span> {back.label}
        </a>
      ) : null}
      <IntelHeader eyebrow={eyebrow} title={title} description={description} actions={actions} />
      <AiTabs active={active} counts={counts} />
      {children}
    </PageShell>
  );
}

/** Compact version of the Store Checker hero: mint wash, faint glows, dotted texture. */
export function IntelHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="relative isolate overflow-hidden rounded-3xl border border-emerald-100/80 bg-gradient-to-b from-[#f2fbf7] via-white to-white px-6 py-7 shadow-[0_1px_2px_rgba(16,24,20,0.04),0_20px_50px_-30px_rgba(15,118,110,0.25)] md:px-8 md:py-8">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="ai-aurora absolute -left-20 -top-32 h-72 w-[26rem] rounded-full bg-emerald-200/40 blur-3xl" />
        <div className="ai-aurora-alt absolute -right-16 -top-24 h-64 w-80 rounded-full bg-sky-200/35 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(15,118,110,0.09)_1px,transparent_1px)] [background-size:20px_20px] [mask-image:radial-gradient(ellipse_at_30%_0%,#000_15%,transparent_65%)]" />
      </div>
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="ai-fade-up min-w-0">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-brand-primary shadow-sm ring-1 ring-brand-primary/20 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-primary" aria-hidden="true" />
            {eyebrow}
          </p>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 md:text-[30px]">{title}</h1>
          {description ? <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-500">{description}</p> : null}
        </div>
        {actions ? <div className="ai-fade-up flex shrink-0 flex-wrap items-center gap-2 [animation-delay:80ms]">{actions}</div> : null}
      </div>
    </header>
  );
}

/** Segmented filter (links), same look as the Find-new-stores filter. */
export function SegmentLinks({ items }: { items: { href: string; label: string; count?: number; active: boolean }[] }) {
  return (
    <div className="inline-flex h-10 items-center gap-1 rounded-[10px] bg-surface p-1 ring-1 ring-inset ring-border" role="group">
      {items.map((it) => (
        <a
          key={it.href}
          href={it.href}
          aria-current={it.active ? "true" : undefined}
          className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[7px] px-3 text-sm font-medium transition-colors ${
            it.active ? "bg-white text-text shadow-sm ring-1 ring-border" : "text-text-muted hover:text-text"
          }`}
        >
          {it.label}
          {it.count != null ? <span className={`text-xs tabular-nums ${it.active ? "text-brand-primary" : "text-text-muted"}`}>{it.count}</span> : null}
        </a>
      ))}
    </div>
  );
}
