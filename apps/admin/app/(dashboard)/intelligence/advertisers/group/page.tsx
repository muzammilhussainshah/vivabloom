import type { Metadata } from "next";
import { AdvertiserProfile, CompetitorWatch, connectToDatabase, StoreCheck } from "@monocoupon/db";
import { BackButton, buttonStyles } from "@/components/ui";
import { Card, Pill, SectionHeader } from "@/components/intelligence/ui";
import { ZoomImage } from "@/components/ui/ZoomImage";
import { CountryFlag } from "@/components/intelligence/CountryFlag";
import { LoadProfiles } from "@/components/intelligence/LoadProfiles";
import { WatchButton } from "@/components/intelligence/CompetitorControls";
import { AdvertiserBrands, unreadPictures } from "@/components/intelligence/AdvertiserBrands";
import { summarizeReads, type AdvertiserProfileData } from "@/lib/intelligence/adsTransparency";
import { runLength, shortDay } from "@/lib/intelligence/adDates";
import { registrableDomain } from "@/lib/intelligence/domain";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Advertiser stores · Store Checker" };

/**
 * Every store/website advertised by a group of Google Ads accounts (usually
 * one person or company with several accounts), merged into one list.
 */
export default async function AdvertiserGroupPage({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const ids = [...new Set(((await searchParams).ids ?? "").split(",").map((s) => s.trim()).filter((s) => /^AR\d{8,30}$/.test(s)))].slice(0, 10);
  await connectToDatabase();
  const docs = ids.length ? await AdvertiserProfile.find({ advertiserId: { $in: ids } }).lean() : [];
  // Profiles saved before store names were read from headlines count as missing (reloaded once).
  const profiles = docs.map((d) => d.data as AdvertiserProfileData).filter((p) => Boolean(p?.brands && p.imageAds));
  const watchedCount = ids.length ? await CompetitorWatch.countDocuments({ advertiserId: { $in: ids } }) : 0;
  const missing = ids.filter((id) => !profiles.some((p) => p.advertiserId === id));

  // Merge websites across accounts.
  const merged = new Map<string, { domain: string; root: string; ads: number; accounts: Set<string>; firstShown: string; lastShown: string }>();
  for (const p of profiles) {
    for (const d of p.domains) {
      const row = merged.get(d.domain) ?? { domain: d.domain, root: registrableDomain(d.domain) ?? d.domain, ads: 0, accounts: new Set<string>(), firstShown: d.firstShown, lastShown: d.lastShown };
      row.ads += d.ads;
      row.accounts.add(p.advertiserId);
      if (d.firstShown && d.firstShown < row.firstShown) row.firstShown = d.firstShown;
      if (d.lastShown > row.lastShown) row.lastShown = d.lastShown;
      merged.set(d.domain, row);
    }
  }
  const sites = [...merged.values()].sort((a, b) => b.ads - a.ads || b.lastShown.localeCompare(a.lastShown));
  const checks = sites.length ? ((await StoreCheck.find({ domain: { $in: [...new Set(sites.map((s) => s.root))] } }, "domain").lean()) as unknown as { _id: unknown; domain: string }[]) : [];
  const checkByDomain = new Map(checks.map((c) => [c.domain, String(c._id)]));
  const name = profiles[0]?.name ?? "Advertiser";
  const brandMap = new Map<string, NonNullable<AdvertiserProfileData["brands"]>[number]>();
  for (const p of profiles) {
    // Rebuilt from the saved reads so every store links to its ad (older saves lack the links).
    for (const b of (p.reads ? summarizeReads(p.reads, p.advertiserId).brands : p.brands) ?? []) {
      const key = b.brand.toLowerCase().replace(/[^a-z0-9]/g, "");
      const row = brandMap.get(key);
      if (!row) {
        brandMap.set(key, { ...b });
        continue;
      }
      row.ads += b.ads;
      if (b.firstShown && b.firstShown < row.firstShown) row.firstShown = b.firstShown;
      if (b.lastShown > row.lastShown) row.lastShown = b.lastShown;
    }
  }
  const brands = [...brandMap.values()].sort((a, b) => b.ads - a.ads || b.lastShown.localeCompare(a.lastShown));
  const samples = profiles.flatMap((p) => p.samples.map((s) => ({ ...s, account: p.advertiserId }))).sort((a, b) => b.lastShown.localeCompare(a.lastShown)).slice(0, 8);
  const first = profiles.map((p) => p.firstShown).filter((d): d is string => Boolean(d)).sort()[0] ?? null;
  const last = profiles.map((p) => p.lastShown).filter((d): d is string => Boolean(d)).sort().at(-1) ?? null;

  return (
    <div data-print-report className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-8 md:px-8 md:py-10">
      <div data-print-hide>
        <BackButton href="/intelligence/advertisers" label="Advertiser lookup" />
      </div>
      <p data-print-only className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary">
        Google Ads advertiser report · {profiles[0] ? shortDay(profiles[0].checkedAt.slice(0, 10)) : ""}
      </p>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary">Google Ads advertiser · {ids.length} accounts</p>
          <h1 className="mt-1 text-2xl font-bold text-text md:text-3xl">{name}</h1>
          {profiles[0] ? (
            <p className="mt-2 text-sm text-text-muted">
              <CountryFlag code={profiles[0].country} />
            </p>
          ) : null}
        </div>
        {profiles.length && !missing.length ? (
          <div className="flex flex-wrap items-center gap-2" data-print-hide>
            <WatchButton ids={ids} watching={watchedCount === ids.length} />
            <a href={`/intelligence/advertisers/report?ids=${ids.join(",")}`} className={buttonStyles.secondary} title="Opens a print-ready report — choose “Save as PDF”">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true"><path d="M10 3.5v9M6.5 9 10 12.5 13.5 9M4 15.5h12" /></svg>
              Download PDF
            </a>
            <LoadProfiles ids={ids} button="↻ Refresh all accounts" />
          </div>
        ) : null}
      </header>

      {missing.length ? (
        <Card>
          <LoadProfiles ids={missing} />
        </Card>
      ) : null}

      {profiles.length ? (
        <>
          <dl className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-3">
            {(
              [
                ["Stores in their ads", String(brands.length), `${sites.length} websites · across ${profiles.length} account${profiles.length === 1 ? "" : "s"}`],
                ["Ads read", String(profiles.reduce((n, p) => n + p.adsLoaded, 0)), "their newest ads, per account"],
                ["Advertising for", runLength(first, last), first ? `${shortDay(first)} → ${shortDay(last)}` : ""],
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
            brands={brands}
            textAdsRead={profiles.reduce((n, p) => n + (p.textAdsRead ?? 0), 0)}
            adsLoaded={profiles.reduce((n, p) => n + p.adsLoaded, 0)}
            legacy={false}
            pictures={unreadPictures(profiles)}
          />

          <Card>
            <SectionHeader title="Websites their ads link to" description="Merged from all their accounts, most ads first. Read from the display link of their text ads." aside={<Pill tone="info">{sites.length} websites</Pill>} />
            {sites.length === 0 ? (
              <p className="px-6 py-8 text-sm text-text-muted">No website could be read from their latest ads — they may only run image or video ads.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface/60 text-left text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                      <th className="px-6 py-2.5">Website</th>
                      <th className="px-3 py-2.5 text-right">Ads</th>
                      <th className="px-3 py-2.5 text-right">Accounts</th>
                      <th className="px-3 py-2.5">Running</th>
                      <th className="px-6 py-2.5">In your Store Checker</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {sites.map((s) => {
                      const checkId = checkByDomain.get(s.root);
                      return (
                        <tr key={s.domain} className="hover:bg-surface/50">
                          <td className="px-6 py-3">
                            <a href={`https://${s.domain}`} target="_blank" rel="noopener noreferrer" className="font-medium text-text hover:text-brand-primary hover:underline">
                              {s.domain}
                            </a>
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums">{s.ads}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-text-muted">{s.accounts.size}</td>
                          <td className="px-3 py-3 text-xs tabular-nums text-text-muted">
                            {runLength(s.firstShown, s.lastShown)} · {shortDay(s.firstShown)} → {shortDay(s.lastShown)}
                          </td>
                          <td className="px-6 py-3">
                            {checkId ? (
                              <a href={`/intelligence/${checkId}`} className="font-semibold text-brand-primary hover:underline">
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

          {samples.length ? (
            <Card>
              <SectionHeader title="Latest ads" description="Newest ads across their accounts. Click a picture to enlarge it." />
              <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
                {samples.map((s) => (
                  <div key={s.creativeId} className="flex flex-col gap-2 rounded-xl border border-border p-3">
                    {s.imageUrl ? (
                      <ZoomImage src={s.imageUrl} alt={`Ad by ${name}`} boxClass="block h-28 w-full overflow-hidden rounded-lg bg-surface" imgClass="h-full w-full object-contain" />
                    ) : (
                      <a href={s.url} target="_blank" rel="noopener noreferrer" className="grid h-28 place-items-center rounded-lg bg-surface text-xs font-semibold text-brand-primary hover:underline">
                        View text ad on Google ↗
                      </a>
                    )}
                    <p className="text-[11px] tabular-nums text-text-muted">
                      {shortDay(s.firstShown)} → {shortDay(s.lastShown)} · {runLength(s.firstShown, s.lastShown)}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          <Card>
            <SectionHeader title="Their accounts" />
            <ul className="divide-y divide-border">
              {profiles.map((p) => (
                <li key={p.advertiserId} className="flex items-center justify-between px-6 py-3 text-sm">
                  <span className="font-mono text-xs text-text-muted">{p.advertiserId}</span>
                  <span className="flex items-center gap-4">
                    <span className="tabular-nums text-text-muted">
                      {p.totalAdsLabel ?? "—"} ads · {p.domains.length} websites
                    </span>
                    <a href={`/intelligence/advertisers/${p.advertiserId}`} className="font-semibold text-brand-primary hover:underline">
                      Profile →
                    </a>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      ) : null}
    </div>
  );
}
