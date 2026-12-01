import type { Metadata } from "next";
import { IntelFrame, SegmentLinks } from "@/components/intelligence/IntelFrame";
import { OpportunityRow } from "@/components/intelligence/OpportunityRow";
import { OPP_GRID } from "@/components/intelligence/aiStyle";
import { getOpportunities, type Decision } from "@/lib/intelligence/competitors";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Opportunities · Store Checker" };

const LABEL: Record<Decision, string> = { go: "Go", check: "Check first", wait: "Wait", avoid: "Avoid" };

/**
 * "Follow the money": every store your saved competitors advertise, ranked.
 * Long-running live ads usually mean the store pays; your own Store Check and
 * ban signals decide Go / Check first / Wait / Avoid.
 */
export default async function OpportunitiesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const raw = (await searchParams).show;
  const show: Decision | "all" = raw === "go" || raw === "check" || raw === "wait" || raw === "avoid" ? raw : "all";
  const all = await getOpportunities();
  const counts = { go: 0, check: 0, wait: 0, avoid: 0 } as Record<Decision, number>;
  for (const o of all) counts[o.decision]++;
  const list = show === "all" ? all : all.filter((o) => o.decision === show);

  return (
    <IntelFrame
      active="opportunities"
      eyebrow="Opportunities"
      title="Stores your competitors make money on"
      description="An ad that has run for months and is still live usually pays — that's their testing, free for you. Your Store Check and ban signals decide the call."
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-3 shadow-[0_1px_2px_rgba(16,24,20,0.04)] sm:flex-row sm:items-center sm:justify-between">
          <SegmentLinks
            items={[
              { href: "/intelligence/opportunities", label: "All", count: all.length, active: show === "all" },
              ...(["go", "check", "wait", "avoid"] as const).map((k) => ({ href: `/intelligence/opportunities?show=${k}`, label: LABEL[k], count: counts[k], active: show === k })),
            ]}
          />
          <p className="px-1 text-xs text-text-muted">Go first, then most competitors live, then longest running.</p>
        </div>

        <p className="px-1 text-sm text-text-muted">
          <span className="font-semibold text-text">{list.length} stores</span> · from every competitor you&apos;ve looked up
        </p>

        {list.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-white px-6 py-14 text-center">
            <p className="text-base font-semibold text-text">Nothing here yet</p>
            <p className="mt-1 text-sm text-text-muted">Look up a few competitors (and read their picture ads) to fill this list.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-[0_1px_2px_rgba(16,24,20,0.04)]">
            <div className={`hidden items-center gap-5 border-b border-border bg-surface/70 px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-text-muted md:grid ${OPP_GRID}`}>
              <span>Store</span>
              <span>AI call</span>
              <span>Competitors</span>
              <span>Running</span>
              <span className="md:text-right">Actions</span>
            </div>
            <ul className="divide-y divide-border">
              {list.map((o, i) => (
                <OpportunityRow key={o.key} o={o} index={i} />
              ))}
            </ul>
          </div>
        )}
      </div>
    </IntelFrame>
  );
}
