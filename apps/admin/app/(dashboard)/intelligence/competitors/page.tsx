import type { Metadata } from "next";
import Link from "next/link";
import { CompetitorAlert, CompetitorWatch, AdvertiserProfile, connectToDatabase } from "@monocoupon/db";
import { BackButton } from "@/components/ui";
import { Card, Pill, SectionHeader, timeAgo } from "@/components/intelligence/ui";
import { CountryFlag } from "@/components/intelligence/CountryFlag";
import { CompetitorScanner, MarkAlertsSeen } from "@/components/intelligence/CompetitorControls";
import type { AdvertiserProfileData } from "@/lib/intelligence/adsTransparency";
import { isLive } from "@/lib/intelligence/competitors";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Competitors · Store Checker" };

const KIND: Record<string, { label: string; tone: "good" | "warn" | "bad" }> = {
  started: { label: "Started a store", tone: "good" },
  stopped: { label: "Stopped a store", tone: "warn" },
  ban_signal: { label: "Possible brand ban", tone: "bad" },
};

/**
 * The competitor watchlist: who you follow, what they changed (alerts), and a
 * scan that runs by itself once a day while this page is open.
 */
export default async function CompetitorsPage() {
  await connectToDatabase();
  const [watch, alerts] = await Promise.all([
    CompetitorWatch.find({}).sort({ createdAt: 1 }).lean(),
    CompetitorAlert.find({}).sort({ createdAt: -1 }).limit(100).lean(),
  ]);
  const profiles = watch.length ? await AdvertiserProfile.find({ advertiserId: { $in: watch.map((w) => w.advertiserId) } }, "advertiserId data").lean() : [];
  const profileById = new Map(profiles.map((p) => [p.advertiserId, p.data as AdvertiserProfileData]));
  const ids = watch.map((w) => w.advertiserId);
  const oldest = watch.reduce<number>((m, w) => Math.min(m, w.lastScanAt ? new Date(w.lastScanAt).getTime() : 0), Number.MAX_SAFE_INTEGER);
  // eslint-disable-next-line react-hooks/purity -- server-rendered once per request
  const now = Date.now();
  // Don't auto-scan again within an hour of a scan Google refused (it only prolongs the block).
  const recentlyBlocked = watch.some((w) => w.lastError && now - new Date(w.updatedAt).getTime() < 3_600_000);
  const stale = ids.length > 0 && now - oldest > 86_400_000 && !recentlyBlocked;
  const unseen = alerts.filter((a) => !a.seen).length;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-8 md:px-8 md:py-10">
      <BackButton href="/intelligence" label="Store Checker" />
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary">Competitor watch</p>
          <h1 className="mt-1 text-2xl font-bold text-text md:text-3xl">What your competitors are doing</h1>
          <p className="mt-1 max-w-2xl text-sm text-text-muted">
            Competitors you watch are re-read once a day while this page is open (or when you click Scan). You get an alert when they start or stop advertising a store — and a warning when several stop the same store together.
          </p>
        </div>
        <CompetitorScanner ids={ids} auto={stale} />
      </header>

      <Card>
        <SectionHeader
          title="Alerts"
          description="Newest first. A competitor starting a store means they found it worth testing; stopping after a long run often means it stopped paying or got banned."
          aside={
            <span className="flex items-center gap-3">
              {unseen ? <Pill tone="info">{unseen} new</Pill> : null}
              {unseen ? <MarkAlertsSeen /> : null}
            </span>
          }
        />
        {alerts.length === 0 ? (
          <p className="px-6 py-8 text-sm text-text-muted">
            No alerts yet. {ids.length ? "They appear after the next scan finds a change." : "Watch a competitor first — open an advertiser and click “Watch competitor”."}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {alerts.map((a) => {
              const k = KIND[a.kind] ?? KIND.started!;
              return (
                <li key={String(a._id)} className={`flex flex-col gap-1 px-6 py-3 text-sm sm:flex-row sm:items-start sm:justify-between ${a.seen ? "" : "bg-brand-primary/[0.04]"}`}>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <Pill tone={k.tone}>{k.label}</Pill>
                      <span className="font-semibold text-text">{a.brand}</span>
                      {a.advertiserName ? (
                        <a href={`/intelligence/advertisers/${a.advertiserId}`} className="text-text-muted hover:text-brand-primary hover:underline">
                          by {a.advertiserName}
                        </a>
                      ) : null}
                    </p>
                    <p className="mt-1 text-xs text-text-muted">{a.detail}</p>
                  </div>
                  <span className="flex shrink-0 items-center gap-3 text-xs text-text-muted">
                    {a.adUrl ? (
                      <a href={a.adUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-primary hover:underline">
                        View ad ↗
                      </a>
                    ) : null}
                    <a href={`/intelligence?check=${encodeURIComponent(a.brand)}`} className="font-semibold text-brand-primary hover:underline">
                      Check store →
                    </a>
                    <span>{timeAgo(new Date(a.createdAt).toISOString())}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <SectionHeader title="Watchlist" description="Add competitors from any advertiser page with “Watch competitor”." aside={<Pill tone="muted">{watch.length} watched</Pill>} />
        {watch.length === 0 ? (
          <p className="px-6 py-8 text-sm text-text-muted">
            Nobody watched yet. Search an advertiser on{" "}
            <Link href="/intelligence/advertisers" className="font-semibold text-brand-primary hover:underline">
              Advertiser lookup
            </Link>{" "}
            and click “Watch competitor”.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {watch.map((w) => {
              const p = profileById.get(w.advertiserId);
              const brands = p?.brands ?? [];
              const live = p ? brands.filter((b) => isLive(b, p.checkedAt)).length : 0;
              return (
                <li key={w.advertiserId} className="flex flex-col gap-1 px-6 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <a href={`/intelligence/advertisers/${w.advertiserId}`} className="font-semibold text-text hover:text-brand-primary hover:underline">
                      {w.name ?? w.advertiserId}
                    </a>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-text-muted">
                      <CountryFlag code={w.country} />
                      <span>·</span>
                      <span>
                        {brands.length} stores ({live} live)
                      </span>
                      <span>·</span>
                      <span className="font-mono">{w.advertiserId}</span>
                    </p>
                  </div>
                  <span className={`text-xs ${w.lastError ? "text-red-700" : "text-text-muted"}`}>
                    {w.lastError ? `Last scan failed: ${w.lastError}` : w.lastScanAt ? `Scanned ${timeAgo(new Date(w.lastScanAt).toISOString())}` : "Not scanned yet"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
