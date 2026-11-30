import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdvertiserProfile, connectToDatabase } from "@monocoupon/db";
import { PrintOnOpen } from "@/components/intelligence/PrintOnOpen";
import { summarizeReads, type AdvertiserProfileData } from "@/lib/intelligence/adsTransparency";
import { countryName, runLength, shortDay } from "@/lib/intelligence/adDates";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Advertiser report" };

type Brand = NonNullable<AdvertiserProfileData["brands"]>[number];

/**
 * A print-ready (A4) document of one advertiser — or several accounts of the
 * same advertiser — made for "Save as PDF": large text, one block per store
 * instead of wide tables, and every store/headline/website a clickable link.
 * Reads only saved profiles (no Google calls).
 */
export default async function AdvertiserReportPage({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const ids = [...new Set(((await searchParams).ids ?? "").split(",").map((s) => s.trim()).filter((s) => /^AR\d{8,30}$/.test(s)))].slice(0, 10);
  if (!ids.length) notFound();
  await connectToDatabase();
  const docs = await AdvertiserProfile.find({ advertiserId: { $in: ids } }).lean();
  const profiles = ids.map((id) => docs.find((d) => d.advertiserId === id)?.data as AdvertiserProfileData | undefined).filter((p): p is AdvertiserProfileData => Boolean(p));
  if (!profiles.length) notFound();

  // Merge stores and websites across accounts.
  const brandMap = new Map<string, Brand>();
  const siteMap = new Map<string, { domain: string; ads: number; firstShown: string; lastShown: string }>();
  for (const p of profiles) {
    const s = p.reads ? summarizeReads(p.reads, p.advertiserId) : { brands: p.brands ?? [], domains: p.domains };
    for (const b of s.brands ?? []) {
      const key = b.brand.toLowerCase().replace(/[^a-z0-9]/g, "");
      const row = brandMap.get(key);
      if (!row) brandMap.set(key, { ...b });
      else {
        row.ads += b.ads;
        if (b.firstShown && b.firstShown < row.firstShown) row.firstShown = b.firstShown;
        if (b.lastShown > row.lastShown) row.lastShown = b.lastShown;
      }
    }
    for (const d of s.domains) {
      const row = siteMap.get(d.domain);
      if (!row) siteMap.set(d.domain, { ...d });
      else {
        row.ads += d.ads;
        if (d.firstShown && d.firstShown < row.firstShown) row.firstShown = d.firstShown;
        if (d.lastShown > row.lastShown) row.lastShown = d.lastShown;
      }
    }
  }
  const brands = [...brandMap.values()].sort((a, b) => b.lastShown.localeCompare(a.lastShown) || b.ads - a.ads);
  const sites = [...siteMap.values()].sort((a, b) => b.ads - a.ads);
  const name = profiles[0]!.name;
  const first = profiles.map((p) => p.firstShown).filter((d): d is string => Boolean(d)).sort()[0] ?? null;
  const last = profiles.map((p) => p.lastShown).filter((d): d is string => Boolean(d)).sort().at(-1) ?? null;
  const adsRead = profiles.reduce((n, p) => n + p.adsLoaded, 0);
  const pictures = profiles.reduce((n, p) => n + (p.imageAds?.length ?? 0), 0);
  const picturesRead = profiles.reduce((n, p) => n + (p.imageAds ?? []).filter((a) => p.reads?.[a.creativeId]).length, 0);
  const reportDate = shortDay(profiles.map((p) => p.checkedAt).sort().at(-1)!.slice(0, 10));
  const backHref = ids.length === 1 ? `/intelligence/advertisers/${ids[0]}` : `/intelligence/advertisers/group?ids=${ids.join(",")}`;
  const link = "text-[#0b57d0] underline decoration-[#0b57d0]/30 underline-offset-2";

  return (
    <article data-print-report data-print-doc className="mx-auto w-full max-w-[780px] bg-white px-6 py-8 text-[15px] leading-relaxed text-[#111] md:my-6 md:rounded-2xl md:border md:border-border md:px-12 md:py-10">
      <PrintOnOpen fileName={`${name} - Google Ads advertiser report`} backHref={backHref} />

      <header className="border-b-2 border-[#111] pb-4">
        <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#1f6f5c]">Google Ads advertiser report · {reportDate}</p>
        <h1 className="mt-1 text-[28px] font-bold leading-tight">{name}</h1>
        <p className="mt-1 text-[15px] text-[#333]">
          {countryName(profiles[0]!.country)} · {profiles.length} Google Ads account{profiles.length === 1 ? "" : "s"} ·{" "}
          <a href={`https://adstransparency.google.com/advertiser/${profiles[0]!.advertiserId}`} className={link}>
            open on Google
          </a>
        </p>
      </header>

      <section className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-[15px]">
        <Fact label="Stores in their ads" value={String(brands.length)} />
        <Fact label="Advertising for" value={`${runLength(first, last)}${first ? ` (since ${shortDay(first)})` : ""}`} />
        <Fact label="Ads read" value={`${adsRead} newest ads${pictures ? ` · ${picturesRead} of ${pictures} picture ads read with AI` : ""}`} />
        <Fact label="Websites their ads link to" value={String(sites.length)} />
      </section>

      <section className="mt-8">
        <h2 className="border-b border-[#ccc] pb-1.5 text-[20px] font-bold">Stores they advertise ({brands.length})</h2>
        <p className="mt-1.5 text-[13px] text-[#555]">Newest first. Click a store or headline to open that ad on Google; click the website to visit it.</p>
        {brands.length === 0 ? (
          <p className="mt-4">No store names found in their ads yet.</p>
        ) : (
          <ol className="mt-3">
            {brands.map((b, i) => (
              <li key={b.brand} className="break-inside-avoid border-b border-[#e5e5e5] py-3">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-[16px] font-semibold">
                    <span className="mr-2 text-[#888]">{i + 1}.</span>
                    {b.adUrl ? (
                      <a href={b.adUrl} className={link}>
                        {b.brand}
                      </a>
                    ) : (
                      b.brand
                    )}
                  </p>
                  <p className="shrink-0 text-[14px] text-[#333]">
                    {b.ads} ad{b.ads === 1 ? "" : "s"} · {runLength(b.firstShown, b.lastShown)}
                  </p>
                </div>
                <p className="mt-0.5 pl-7 text-[13px] text-[#555]">
                  {shortDay(b.firstShown)} → {shortDay(b.lastShown)}
                  {b.domain ? (
                    <>
                      {" "}· via{" "}
                      <a href={`https://${b.domain}`} className={link}>
                        {b.domain}
                      </a>
                    </>
                  ) : null}
                </p>
                {b.headline ? (
                  <p className="mt-1 pl-7 text-[14px] italic text-[#222]">
                    {b.adUrl ? (
                      <a href={b.adUrl} className={link}>
                        “{b.headline}”
                      </a>
                    ) : (
                      <>“{b.headline}”</>
                    )}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </section>

      {sites.length ? (
        <section className="mt-8 break-inside-avoid">
          <h2 className="border-b border-[#ccc] pb-1.5 text-[20px] font-bold">Websites their ads link to ({sites.length})</h2>
          <ul className="mt-2">
            {sites.map((s) => (
              <li key={s.domain} className="flex items-baseline justify-between gap-4 border-b border-[#eee] py-2 text-[15px]">
                <a href={`https://${s.domain}`} className={link}>
                  {s.domain}
                </a>
                <span className="shrink-0 text-[14px] text-[#333]">
                  {s.ads} ad{s.ads === 1 ? "" : "s"} · {shortDay(s.firstShown)} → {shortDay(s.lastShown)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-8 break-inside-avoid">
        <h2 className="border-b border-[#ccc] pb-1.5 text-[20px] font-bold">Google Ads accounts ({profiles.length})</h2>
        <ul className="mt-2">
          {profiles.map((p) => (
            <li key={p.advertiserId} className="flex items-baseline justify-between gap-4 border-b border-[#eee] py-2 text-[15px]">
              <a href={`https://adstransparency.google.com/advertiser/${p.advertiserId}`} className={`${link} font-mono text-[13px]`}>
                {p.advertiserId}
              </a>
              <span className="shrink-0 text-[14px] text-[#333]">
                {p.totalAdsLabel ?? "?"} ads in total · {(p.brands ?? []).length} stores
              </span>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-8 border-t border-[#ccc] pt-3 text-[12px] text-[#666]">
        Source: Google Ads Transparency Center (public). Store names are read from each ad&apos;s headline — text ads directly, picture ads with AI — so a few may be shortened or missing. Dates are when Google first and last showed the ad.
      </p>
    </article>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-l-[3px] border-[#1f6f5c] pl-3">
      <p className="text-[12px] uppercase tracking-wide text-[#666]">{label}</p>
      <p className="text-[17px] font-semibold">{value}</p>
    </div>
  );
}
