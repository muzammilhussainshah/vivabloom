import type { Metadata } from "next";
import Link from "next/link";
import { AdvertiserProfile, CompetitorAlert, CompetitorWatch, connectToDatabase, StoreCheck } from "@monocoupon/db";
import { STORE_CHECK_STEPS, getResearchCountry } from "@monocoupon/validation";
import { PageShell } from "@/components/ui";
import { ShortlistPanel } from "@/components/intelligence/ShortlistPanel";
import { StoreList } from "@/components/intelligence/StoreList";
import { AiHero } from "@/components/intelligence/AiHero";
import { AiTabs } from "@/components/intelligence/AiTabs";
import { DiscoverPanel, type DiscoverView } from "@/components/intelligence/DiscoverPanel";
import { timeAgo } from "@/components/intelligence/ui";
import { toView } from "@/lib/intelligence/runner";
import { countPendingEnrichment, countShortlist, getAllDiscoveredStores, getShortlistMatcher, getShortlistStores, getDiscovery, listDiscoveryHistory } from "@/lib/intelligence/discover";
import type { StoreCheckView } from "@/lib/intelligence/types";
import { isAvoidStore, sortChecks } from "@/lib/intelligence/sort";
import { toRow } from "@/lib/intelligence/rows";

export const metadata: Metadata = { title: "Store Checker" };
export const dynamic = "force-dynamic";

/** The "Find new stores" tab: saved search history + the selected search (or every store found), all read from the database for free. */
async function loadFindTab(searchId: string | undefined): Promise<{ history: Awaited<ReturnType<typeof listDiscoveryHistory>>; view: DiscoverView | null; totalFound: number; pending: number }> {
  const [history, all, pending] = await Promise.all([listDiscoveryHistory(), getAllDiscoveredStores(), countPendingEnrichment()]);
  const selectedId = searchId ?? history[0]?.id;
  if (selectedId === "all") {
    return {
      history,
      pending,
      totalFound: all.length,
      view: { id: "all", title: "All found stores", subtitle: `${all.length} stores with affiliate programs from ${history.length} saved searches`, stores: all, hidden: [], legacy: false, params: null },
    };
  }
  const d = selectedId ? await getDiscovery(selectedId) : null;
  const view: DiscoverView | null = d
    ? {
        id: d.id,
        title: `${d.category}${d.keyword ? ` · ${d.keyword}` : ""}`,
        subtitle: `${getResearchCountry(d.country)?.name ?? d.country.toUpperCase()} · saved ${timeAgo(d.createdAt)} · reopens free`,
        stores: d.stores,
        hidden: d.hidden,
        legacy: d.legacy,
        params: { country: d.country, category: d.category, keyword: d.keyword },
      }
    : null;
  return { history, view, totalFound: all.length, pending };
}

export default async function StoreCheckerPage({ searchParams }: { searchParams: Promise<{ tab?: string; search?: string; check?: string }> }) {
  const { tab: rawTab, search, check: prefill } = await searchParams;
  const tab = rawTab === "find" ? "find" : rawTab === "shortlist" ? "shortlist" : rawTab === "avoid" ? "avoid" : rawTab === "archived" ? "archived" : "checked";
  await connectToDatabase();
  const [shortlistCount, shortlistStores, newAlerts, advertiserCount, watchedCount] = await Promise.all([
    countShortlist(),
    tab === "shortlist" ? getShortlistStores() : Promise.resolve(null),
    CompetitorAlert.countDocuments({ seen: false }).catch(() => 0),
    AdvertiserProfile.countDocuments({}).catch(() => 0),
    CompetitorWatch.countDocuments({}).catch(() => 0),
  ]);
  const [docs, find] = await Promise.all([
    StoreCheck.find({}).sort({ updatedAt: -1 }).limit(300).lean(),
    tab === "find" ? loadFindTab(search) : Promise.resolve(null),
  ]);
  const all = sortChecks(
    docs.map((d) => toView(d as unknown as Record<string, unknown>)),
    "best"
  );
  const isStarred = await getShortlistMatcher();
  const rowOf = (c: StoreCheckView) => toRow(c, STORE_CHECK_STEPS.filter((s) => c.steps[s].status === "done").length, isStarred(c.domain, c.name));
  // Archived stores are hidden from the main lists; risky stores live in their own tab so the main list is only stores worth considering.
  const archived = all.filter((c) => c.archived);
  const live = all.filter((c) => !c.archived);
  const avoid = live.filter(isAvoidStore);
  const promote = live.filter((c) => !isAvoidStore(c));
  const checks = tab === "avoid" ? avoid : tab === "archived" ? archived : promote;

  return (
    <PageShell>
      <AiHero
        prefill={prefill?.slice(0, 120)}
        stats={{ checked: live.length, promote: promote.length, advertisers: advertiserCount, watched: watchedCount, newAlerts }}
      />

      <AiTabs active={tab} counts={{ shortlist: shortlistCount, promote: promote.length, avoid: avoid.length, archived: archived.length, alerts: newAlerts }} />

      {tab === "shortlist" ? (
        <ShortlistPanel stores={shortlistStores ?? []} />
      ) : tab === "find" ? (
        <DiscoverPanel history={find?.history ?? []} view={find?.view ?? null} totalFound={find?.totalFound ?? 0} pendingEnrich={find?.pending ?? 0} />
      ) : checks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-white px-6 py-14 text-center">
          <p className="text-base font-semibold text-text">
            {tab === "avoid" ? "No risky stores" : tab === "archived" ? "Nothing archived" : avoid.length || archived.length ? "No stores to promote yet" : "No stores checked yet"}
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-text-muted">
            {tab === "avoid" ? (
              "Stores whose terms ban your ads, or that look high risk, will appear here."
            ) : tab === "archived" ? (
              "Use the archive icon on a store to move it out of your main list. You can restore it any time."
            ) : (
              <>
                Paste a store link above, or use{" "}
                <Link href="/intelligence?tab=find" className="font-semibold text-brand-primary hover:underline">
                  Find new stores
                </Link>{" "}
                to discover brands with affiliate programs in your market.
              </>
            )}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {tab === "avoid" && (
            <div className="flex gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-500 text-[11px] font-bold text-white" aria-hidden="true">
                !
              </span>
              <p className="text-sm text-red-900">
                Don&apos;t spend on ads for these stores: their own affiliate terms ban how you advertise (coupon sites, brand or brand + coupon keywords), or the store
                looks high risk. They&apos;re kept here so you don&apos;t check them again by mistake.
              </p>
            </div>
          )}
          <StoreList key={tab} rows={checks.map(rowOf)} tab={tab} />
        </div>
      )}
    </PageShell>
  );
}
