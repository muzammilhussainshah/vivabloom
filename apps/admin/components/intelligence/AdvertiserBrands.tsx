import { connectToDatabase, StoreCheck } from "@monocoupon/db";
import type { AdvertiserProfileData } from "@/lib/intelligence/adsTransparency";
import { runLength, shortDay } from "@/lib/intelligence/adDates";
import { Card, Pill, SectionHeader } from "@/components/intelligence/ui";
import { ReadPictureAds } from "@/components/intelligence/ReadPictureAds";

type Brand = NonNullable<AdvertiserProfileData["brands"]>[number];
const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Brand → StoreCheck id, for brands you've already checked (matched by name or domain stem). */
async function checkedBrands(brands: Brand[]): Promise<Map<string, string>> {
  if (!brands.length) return new Map();
  await connectToDatabase();
  const checks = (await StoreCheck.find({}, "name domain identity.name").lean()) as unknown as { _id: unknown; name: string | null; domain: string; identity?: { name?: string } | null }[];
  const byKey = new Map<string, string>();
  for (const c of checks) {
    for (const k of [c.name, c.identity?.name, c.domain.split(".")[0]]) if (k && compact(k).length >= 3) byKey.set(compact(k), String(c._id));
  }
  return new Map(brands.map((b) => [b.brand, byKey.get(compact(b.brand)) ?? ""]).filter(([, id]) => id) as [string, string][]);
}

/** Picture-ad counts for the AI button: totals plus how many are still unread per account. */
export function unreadPictures(profiles: AdvertiserProfileData[]) {
  const perAccount = profiles.map((p) => ({ id: p.advertiserId, unread: (p.imageAds ?? []).filter((a) => !p.reads?.[a.creativeId]).length }));
  return {
    total: profiles.reduce((n, p) => n + (p.imageAds?.length ?? 0), 0),
    unread: perAccount.reduce((n, a) => n + a.unread, 0),
    perAccount: perAccount.filter((a) => a.unread > 0),
  };
}

/** "Stores in their ads": the brands named in an advertiser's ad headlines. */
export async function AdvertiserBrands({
  brands,
  textAdsRead,
  adsLoaded,
  legacy,
  pictures,
}: {
  brands: Brand[];
  textAdsRead: number | null;
  adsLoaded: number;
  legacy: boolean;
  pictures: { total: number; unread: number; perAccount: { id: string; unread: number }[] };
}) {
  const checked = await checkedBrands(brands);
  return (
    <Card>
      <SectionHeader
        title="Stores in their ads"
        description={
          legacy
            ? "Refresh this advertiser to read the store names from their ad headlines."
            : `From the headlines of their latest ${adsLoaded} ads: ${textAdsRead ?? 0} text ads, plus ${pictures.total - pictures.unread} of ${pictures.total} picture ads read with AI — e.g. “35% Off Polymaker Discounts” → Polymaker.`
        }
        aside={<Pill tone="info">{brands.length} stores</Pill>}
      />
      {pictures.unread > 0 && !legacy ? (
        <div className="flex flex-col gap-2 border-b border-border bg-brand-primary/[0.04] px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-text">
            <strong>{pictures.unread} picture ads</strong> haven&apos;t been read yet — they usually name many more stores. AI reads about 10 a minute (Groq&apos;s free per-minute limit, ~200 tokens each).
          </p>
          <ReadPictureAds accounts={pictures.perAccount} />
        </div>
      ) : null}
      {brands.length === 0 ? (
        <p className="px-6 py-8 text-sm text-text-muted">{legacy ? "Not read yet." : "No store name found in their text ad headlines — open their ads below to see them."}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-border bg-surface/60 text-left text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <th className="px-6 py-2.5">Store</th>
                <th className="px-3 py-2.5 text-right">Ads</th>
                <th className="px-3 py-2.5">Running</th>
                <th className="px-3 py-2.5">Example headline</th>
                <th className="px-6 py-2.5">In your Store Checker</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {brands.map((b) => {
                const checkId = checked.get(b.brand);
                return (
                  <tr key={b.brand} className="align-top hover:bg-surface/50">
                    <td className="px-6 py-3">
                      {b.adUrl ? (
                        <a href={b.adUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-text hover:text-brand-primary hover:underline" title="Open this ad on Google">
                          {b.brand}
                        </a>
                      ) : (
                        <p className="font-semibold text-text">{b.brand}</p>
                      )}
                      {b.domain ? (
                        <p className="text-[11px] text-text-muted">
                          via{" "}
                          <a href={`https://${b.domain}`} target="_blank" rel="noopener noreferrer" className="hover:text-brand-primary hover:underline">
                            {b.domain}
                          </a>
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{b.ads}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs tabular-nums text-text-muted">
                      {runLength(b.firstShown, b.lastShown)}
                      <br />
                      {shortDay(b.firstShown)} → {shortDay(b.lastShown)}
                    </td>
                    <td className="max-w-xs px-3 py-3 text-xs text-text">
                      {b.adUrl ? (
                        <a href={b.adUrl} target="_blank" rel="noopener noreferrer" className="hover:text-brand-primary hover:underline">
                          “{b.headline}” <span className="text-brand-primary">↗</span>
                        </a>
                      ) : (
                        <>“{b.headline}”</>
                      )}
                    </td>
                    <td className="px-6 py-3">
                      {checkId ? (
                        <a href={`/intelligence/${checkId}`} className="font-semibold text-brand-primary hover:underline">
                          Open report →
                        </a>
                      ) : (
                        <span className="text-xs text-text-muted">Not checked yet</span>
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
  );
}
