import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdvertiserProfile, CompetitorWatch, connectToDatabase, StoreCheck } from "@monocoupon/db";
import { buttonStyles } from "@/components/ui";
import { IntelFrame } from "@/components/intelligence/IntelFrame";
import { ApiLoadButton } from "@/components/intelligence/ApiLoadButton";
import { AdvertiserBrands, unreadPictures } from "@/components/intelligence/AdvertiserBrands";
import { AdvertiserHistory } from "@/components/intelligence/AdvertiserHistory";
import { WatchButton } from "@/components/intelligence/CompetitorControls";
import { Card, Pill, SectionHeader, timeAgo } from "@/components/intelligence/ui";
import { ZoomImage } from "@/components/ui/ZoomImage";
import { creativeUrl, summarizeReads, type AdvertiserProfileData } from "@/lib/intelligence/adsTransparency";
import { runLength, shortDay } from "@/lib/intelligence/adDates";
import { CountryFlag } from "@/components/intelligence/CountryFlag";
import { registrableDomain } from "@/lib/intelligence/domain";

export const dynamic = "force-dynamic";

async function load(advertiserId: string) {
  await connectToDatabase();
  const doc = await AdvertiserProfile.findOne({ advertiserId }).lean();
  return (doc?.data as AdvertiserProfileData | null) ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ advertiserId: string }> }): Promise<Metadata> {
  const { advertiserId } = await params;
  const p = /^AR\d{8,30}$/.test(advertiserId) ? await load(advertiserId) : null;
  return { title: `${p?.name ?? "Advertiser"} · Store Checker` };
}

export default async function AdvertiserPage({ params, searchParams }: { params: Promise<{ advertiserId: string }>; searchParams: Promise<{ from?: string }> }) {
  const { advertiserId } = await params;
  const back = await backLink((await searchParams).from);
  if (!/^AR\d{8,30}$/.test(advertiserId)) notFound();
  const saved = await load(advertiserId);
  // Profiles saved before store names were read from headlines are reloaded once.
  const p = saved?.brands && saved.imageAds ? saved : null;
  const endpoint = `/api/intelligence/advertisers/${advertiserId}`;
  const watching = Boolean(await CompetitorWatch.exists({ advertiserId }));

  // Which of their websites you've already checked.
  const sites = (p?.domains ?? []).map((d) => ({ ...d, root: registrableDomain(d.domain) ?? d.domain }));
  const checks = sites.length
    ? ((await StoreCheck.find({ domain: { $in: [...new Set(sites.map((s) => s.root))] } }, "domain name").lean()) as unknown as { _id: unknown; domain: string; name: string | null }[])
    : [];
  const checkByDomain = new Map(checks.map((c) => [c.domain, c]));
  // "Now" = when the profile was loaded (the data's own clock), so the page stays pure.
  const active = p?.lastShown ? Date.parse(p.checkedAt) - Date.parse(p.lastShown) < 3 * 86_400_000 : false;

  return (
    <IntelFrame
      active={null}
      back={back}
      eyebrow="Google Ads advertiser"
      title={p?.name ?? "Loading advertiser…"}
      description={
        p ? (
          <span className="flex flex-wrap items-center gap-2">
            <CountryFlag code={p.country} />
            <span aria-hidden>·</span>
            {active ? <Pill tone="good">Advertising now</Pill> : <Pill tone="muted">Not seen in the last 3 days</Pill>}
            <span aria-hidden>·</span>
            <a href={`https://adstransparency.google.com/advertiser/${advertiserId}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-primary hover:underline">
              Open on Google ↗
            </a>
          </span>
        ) : undefined
      }
      actions={
        p ? (
          <>
            <WatchButton ids={[advertiserId]} watching={watching} />
            <a href={`/intelligence/advertisers/report?ids=${advertiserId}`} className={buttonStyles.secondary} title="Opens a print-ready report — choose “Save as PDF”">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true"><path d="M10 3.5v9M6.5 9 10 12.5 13.5 9M4 15.5h12" /></svg>
              Download PDF
            </a>
            <ApiLoadButton endpoint={endpoint} label="↻ Refresh" busyLabel="Refreshing…" variant="secondary" />
          </>
        ) : undefined
      }
    >
      {!p ? (
        <Card>
          <div className="flex flex-col items-start gap-3 px-6 py-10">
            <p className="text-sm text-text-muted">Loading this advertiser from the Google Ads Transparency Center — reading their latest ads takes about 10 seconds…</p>
            <ApiLoadButton endpoint={endpoint} label="Load advertiser" busyLabel="Reading their ads…" auto />
          </div>
        </Card>
      ) : (
        <>

          <dl className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ["Total ads (all time)", p.totalAdsLabel ?? "—", "every ad this account has run"],
                ["Stores in their ads", p.brands ? String(p.brands.length) : "—", `${sites.length} website${sites.length === 1 ? "" : "s"} · latest ${p.adsLoaded} ads`],
                ["Advertising for", runLength(p.firstShown, p.lastShown), p.firstShown ? `since ${shortDay(p.firstShown)} (latest ads)` : ""],
                ["Other accounts, same name", String(p.otherAccounts.length), p.otherAccounts.length ? "often the same person or company" : "just this one"],
              ] as [string, string, string][]
            ).map(([label, value, sub]) => (
              <div key={label} className="bg-white px-5 py-4">
                <dt className="text-xs text-text-muted">{label}</dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums text-text">{value}</dd>
                <p className="mt-0.5 text-xs text-text-muted">{sub}</p>
              </div>
            ))}
          </dl>

          <AdvertiserBrands
            brands={(p.reads ? summarizeReads(p.reads, p.advertiserId).brands : p.brands) ?? []}
            textAdsRead={p.textAdsRead ?? null}
            adsLoaded={p.adsLoaded}
            legacy={!p.brands}
            pictures={unreadPictures([p])}
          />

          <Card>
            <SectionHeader
              title="Websites their ads link to"
              description="Read from the display link of their text ads (newest first). Affiliates who link straight to stores show the store's own website here; coupon sites show their own domain."
              aside={<Pill tone="info">{sites.length} websites</Pill>}
            />
            {sites.length === 0 ? (
              <p className="px-6 py-8 text-sm text-text-muted">No website could be read from their latest ads — they may only run image or video ads. Open them on Google to see the ads.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface/60 text-left text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                      <th className="px-6 py-2.5">Website</th>
                      <th className="px-3 py-2.5 text-right">Ads</th>
                      <th className="px-3 py-2.5">Running</th>
                      <th className="px-6 py-2.5">In your Store Checker</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {sites.map((s) => {
                      const c = checkByDomain.get(s.root);
                      return (
                        <tr key={s.domain} className="hover:bg-surface/50">
                          <td className="px-6 py-3">
                            <a href={`https://${s.domain}`} target="_blank" rel="noopener noreferrer" className="font-medium text-text hover:text-brand-primary hover:underline">
                              {s.domain}
                            </a>
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums">{s.ads}</td>
                          <td className="px-3 py-3 text-xs tabular-nums text-text-muted">
                            {runLength(s.firstShown, s.lastShown)} · {shortDay(s.firstShown)} → {shortDay(s.lastShown)}
                          </td>
                          <td className="px-6 py-3">
                            {c ? (
                              <a href={`/intelligence/${String(c._id)}`} className="font-semibold text-brand-primary hover:underline">
                                Open report →
                              </a>
                            ) : (
                              <a href={`/intelligence/advertisers?q=${encodeURIComponent(s.root)}`} className="text-text-muted hover:text-brand-primary hover:underline">
                                Who else advertises it?
                              </a>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <SectionHeader title="Latest ads" description="Click a picture to enlarge it. Text ads open on Google." />
            <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
              {p.samples.map((s) => (
                <div key={s.creativeId} className="flex flex-col gap-2 rounded-xl border border-border p-3">
                  {s.imageUrl ? (
                    <ZoomImage src={s.imageUrl} alt={`Ad by ${p.name}`} boxClass="block h-28 w-full overflow-hidden rounded-lg bg-surface" imgClass="h-full w-full object-contain" />
                  ) : (
                    <a href={creativeUrl(advertiserId, s.creativeId)} target="_blank" rel="noopener noreferrer" className="grid h-28 place-items-center rounded-lg bg-surface text-xs font-semibold text-brand-primary hover:underline">
                      View text ad on Google ↗
                    </a>
                  )}
                  {s.headline ? <p className="line-clamp-2 text-xs font-medium text-text">“{s.headline}”</p> : null}
                  <p className="text-[11px] tabular-nums text-text-muted">
                    {shortDay(s.firstShown)} → {shortDay(s.lastShown)} · {runLength(s.firstShown, s.lastShown)}
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <AdvertiserHistory advertiserId={advertiserId} />

          {p.otherAccounts.length ? (
            <Card>
              <SectionHeader title="Other accounts with the same name" description="Separate Google Ads accounts registered under exactly the same verified name." />
              <ul className="divide-y divide-border">
                {p.otherAccounts.map((o) => (
                  <li key={o.id} className="flex items-center justify-between px-6 py-3 text-sm">
                    <span className="font-mono text-xs text-text-muted">{o.id}</span>
                    <span className="flex items-center gap-4">
                      <span className="tabular-nums text-text-muted">{o.totalAdsLabel ?? "—"} {o.totalAdsLabel === "1" ? "ad" : "ads"}</span>
                      <a href={`/intelligence/advertisers/${o.id}`} className="font-semibold text-brand-primary hover:underline">
                        Profile →
                      </a>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <p className="text-xs text-text-muted">Google Ads Transparency Center · updated {timeAgo(p.checkedAt)}. Websites come from their latest text ads only, so very old campaigns may be missing.</p>
        </>
      )}
    </IntelFrame>
  );
}

/** "← Back to <store> report" when the admin came from a Store Check report (internal paths only). */
async function backLink(from: string | undefined): Promise<{ href: string; label: string } | undefined> {
  const m = from ? /^\/intelligence\/([a-f0-9]{24})$/i.exec(from) : null;
  if (!m) return undefined;
  await connectToDatabase();
  const c = (await StoreCheck.findById(m[1], "name domain").lean()) as { name?: string | null; domain?: string } | null;
  return c ? { href: from!, label: `Back to ${c.name ?? c.domain} report` } : undefined;
}
