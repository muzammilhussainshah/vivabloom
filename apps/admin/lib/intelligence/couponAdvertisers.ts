import { AdvertiserProfile, connectToDatabase } from "@monocoupon/db";
import { summarizeReads, type AdvertiserProfileData } from "./adsTransparency";

/**
 * Coupon-site advertisers of a store: advertisers whose ads send people to
 * their OWN site (e.g. Zeerak → wearablereport.com) but name the store in the
 * headline ("$350 Off Halo Collar Coupons"). Google's ad library can't find
 * them by the store's domain, so we look through every advertiser profile
 * already saved in our database. Free — no Google calls.
 */

export interface CouponAdvertiser {
  advertiserId: string;
  name: string;
  country: string | null;
  /** Their ads naming this store. */
  ads: number;
  firstShown: string;
  lastShown: string;
  live: boolean;
  headline: string;
  adUrl: string | null;
  /** The coupon site the ads point to. */
  via: string | null;
  /** When their profile was last read. */
  checkedAt: string;
}

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const DAY = 86_400_000;

/** `names`: the store's brand name(s) and domain stem, e.g. ["Halo Collar", "halocollar"]. */
export async function findCouponAdvertisers(names: (string | null | undefined)[], excludeIds: string[] = []): Promise<CouponAdvertiser[]> {
  const wanted = new Set(names.filter((n): n is string => Boolean(n)).map(key).filter((k) => k.length >= 3));
  if (!wanted.size) return [];
  await connectToDatabase();
  const docs = await AdvertiserProfile.find({ advertiserId: { $nin: excludeIds } }, "advertiserId data").lean();
  const out: CouponAdvertiser[] = [];
  for (const d of docs) {
    const p = d.data as AdvertiserProfileData | null;
    if (!p) continue;
    const brands = (p.reads ? summarizeReads(p.reads, p.advertiserId).brands : p.brands) ?? [];
    const b = brands.find((x) => wanted.has(key(x.brand)));
    if (!b) continue;
    out.push({
      advertiserId: p.advertiserId,
      name: p.name,
      country: p.country,
      ads: b.ads,
      firstShown: b.firstShown,
      lastShown: b.lastShown,
      live: Boolean(b.lastShown) && Date.parse(p.checkedAt) - Date.parse(b.lastShown) <= 3 * DAY,
      headline: b.headline,
      adUrl: b.adUrl ?? null,
      via: b.domain,
      checkedAt: p.checkedAt,
    });
  }
  return out.sort((a, b) => Number(b.live) - Number(a.live) || b.lastShown.localeCompare(a.lastShown));
}
