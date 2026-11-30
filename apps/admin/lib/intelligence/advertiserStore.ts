import { AdLookupCache, AdvertiserProfile, AdvertiserSnapshot, connectToDatabase } from "@monocoupon/db";
import { summarizeReads, type AdvertiserProfileData } from "./adsTransparency";

/**
 * Everything fetched about advertisers is kept in our own database:
 *  - AdvertiserProfile: the latest full profile (pages read it — no Google call);
 *  - AdvertiserSnapshot: one row per refresh/scan, so the history shows how
 *    their stores changed over time;
 *  - AdLookupCache: name/website search results, reused for a day.
 * Only an explicit Refresh (or a watchlist scan) goes back to Google.
 */

const DAY = 86_400_000;
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export interface SnapshotBrand {
  brand: string;
  key: string;
  firstShown: string;
  lastShown: string;
  ads: number;
  live: boolean;
}

export interface SnapshotView {
  takenAt: string;
  totalAdsLabel: string | null;
  adsLoaded: number;
  brandCount: number;
  liveBrandCount: number;
  domainCount: number;
  brands: SnapshotBrand[];
}

function snapshotBrands(p: AdvertiserProfileData): SnapshotBrand[] {
  const brands = (p.reads ? summarizeReads(p.reads, p.advertiserId).brands : p.brands) ?? [];
  return brands.map((b) => ({
    brand: b.brand,
    key: key(b.brand),
    firstShown: b.firstShown,
    lastShown: b.lastShown,
    ads: b.ads,
    live: Boolean(b.lastShown) && Date.parse(p.checkedAt) - Date.parse(b.lastShown) <= 3 * DAY,
  }));
}

/** Saves the latest profile and appends a history snapshot. */
export async function saveAdvertiserProfile(p: AdvertiserProfileData): Promise<void> {
  await connectToDatabase();
  await AdvertiserProfile.updateOne({ advertiserId: p.advertiserId }, { $set: { name: p.name, data: p, fetchedAt: new Date() } }, { upsert: true });
  const brands = snapshotBrands(p);
  await AdvertiserSnapshot.create({
    advertiserId: p.advertiserId,
    takenAt: new Date(p.checkedAt),
    name: p.name,
    totalAdsLabel: p.totalAdsLabel,
    adsLoaded: p.adsLoaded,
    brandCount: brands.length,
    liveBrandCount: brands.filter((b) => b.live).length,
    domainCount: (p.domains ?? []).length,
    brands,
  });
}

/** Updates the latest snapshot after more ads were read (e.g. picture ads with AI), instead of adding a new one. */
export async function updateLatestSnapshot(p: AdvertiserProfileData): Promise<void> {
  await connectToDatabase();
  const latest = await AdvertiserSnapshot.findOne({ advertiserId: p.advertiserId }, "_id").sort({ takenAt: -1 }).lean();
  if (!latest) return saveAdvertiserProfile(p);
  const brands = snapshotBrands(p);
  await AdvertiserSnapshot.updateOne(
    { _id: latest._id },
    { $set: { brandCount: brands.length, liveBrandCount: brands.filter((b) => b.live).length, domainCount: (p.domains ?? []).length, brands } },
  );
}

/** History of an advertiser, newest first. */
export async function getAdvertiserHistory(advertiserId: string, limit = 30): Promise<SnapshotView[]> {
  await connectToDatabase();
  const rows = await AdvertiserSnapshot.find({ advertiserId }).sort({ takenAt: -1 }).limit(limit).lean();
  return rows.map((r) => ({
    takenAt: new Date(r.takenAt).toISOString(),
    totalAdsLabel: r.totalAdsLabel ?? null,
    adsLoaded: r.adsLoaded ?? 0,
    brandCount: r.brandCount ?? 0,
    liveBrandCount: r.liveBrandCount ?? 0,
    domainCount: r.domainCount ?? 0,
    brands: (r.brands as SnapshotBrand[] | null) ?? [],
  }));
}

/** Stores that appeared / disappeared between two snapshots. */
export function snapshotChanges(newer: SnapshotView, older: SnapshotView | undefined): { added: string[]; removed: string[] } {
  if (!older) return { added: [], removed: [] };
  const before = new Set(older.brands.map((b) => b.key));
  const after = new Set(newer.brands.map((b) => b.key));
  return {
    added: newer.brands.filter((b) => !before.has(b.key)).map((b) => b.brand),
    removed: older.brands.filter((b) => !after.has(b.key)).map((b) => b.brand),
  };
}

/**
 * A saved search result if it is younger than `maxAgeMs` (and `force` is off),
 * otherwise runs `fetcher`, saves and returns its result.
 */
export async function cachedLookup<T>(cacheKey: string, fetcher: () => Promise<T>, opts: { force?: boolean; maxAgeMs?: number } = {}): Promise<{ data: T; fetchedAt: string; fromCache: boolean }> {
  await connectToDatabase();
  const maxAge = opts.maxAgeMs ?? DAY;
  if (!opts.force) {
    const hit = await AdLookupCache.findOne({ key: cacheKey }).lean();
    if (hit && Date.now() - new Date(hit.fetchedAt).getTime() < maxAge) return { data: hit.data as T, fetchedAt: new Date(hit.fetchedAt).toISOString(), fromCache: true };
  }
  const data = await fetcher();
  const fetchedAt = new Date();
  await AdLookupCache.updateOne({ key: cacheKey }, { $set: { data, fetchedAt } }, { upsert: true });
  return { data, fetchedAt: fetchedAt.toISOString(), fromCache: false };
}

/** The last saved result for a search even if it is old — shown when Google is blocking. */
export async function staleLookup<T>(cacheKey: string): Promise<{ data: T; fetchedAt: string } | null> {
  await connectToDatabase();
  const hit = await AdLookupCache.findOne({ key: cacheKey }).lean();
  return hit ? { data: hit.data as T, fetchedAt: new Date(hit.fetchedAt).toISOString() } : null;
}
