import { AdvertiserProfile, CompetitorAlert, CompetitorWatch, connectToDatabase, StoreCheck } from "@monocoupon/db";
import { fetchAdvertiserProfile, imageRead, summarizeReads, type AdvertiserProfileData } from "./adsTransparency";
import { readImageAds } from "./adVision";
import { saveAdvertiserProfile } from "./advertiserStore";

/**
 * Competitor intelligence built only from free data: the public Google Ads
 * Transparency Center (via saved AdvertiserProfiles) + your own Store Checker.
 *
 *  - Watchlist scans compare a competitor's stores before/after → alerts
 *    ("started Momcozy", "stopped Halo Collar").
 *  - When 2+ competitors stop the same store within a week → "ban_signal".
 *  - Opportunities rank every store any saved competitor advertises
 *    ("follow the money": long-running live ads are usually profitable).
 */

type Brand = NonNullable<AdvertiserProfileData["brands"]>[number];
const DAY = 86_400_000;
export const brandKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Live = the ad was still showing within 3 days of when the profile was read. */
export function isLive(b: { lastShown: string }, checkedAt: string): boolean {
  return Boolean(b.lastShown) && Date.parse(checkedAt) - Date.parse(b.lastShown) <= 3 * DAY;
}

function brandsOf(p: AdvertiserProfileData): Brand[] {
  return (p.reads ? summarizeReads(p.reads, p.advertiserId).brands : p.brands) ?? [];
}

/**
 * What changed between two reads of one advertiser: stores that are new and
 * live now, and stores that were live before but haven't shown for 7+ days.
 */
export function diffProfiles(prev: AdvertiserProfileData, next: AdvertiserProfileData): { started: Brand[]; stopped: Brand[] } {
  const before = new Map(brandsOf(prev).map((b) => [brandKey(b.brand), b]));
  const after = new Map(brandsOf(next).map((b) => [brandKey(b.brand), b]));
  const started = [...after.entries()].filter(([k, b]) => isLive(b, next.checkedAt) && (!before.has(k) || !isLive(before.get(k)!, prev.checkedAt))).map(([, b]) => b);
  const stopped = [...before.entries()]
    .filter(([k, b]) => {
      if (!isLive(b, prev.checkedAt)) return false;
      const now = after.get(k);
      // Not in the newest ads any more counts as stopped only if the newest read covers the same period.
      return now ? Date.parse(next.checkedAt) - Date.parse(now.lastShown) >= 7 * DAY : true;
    })
    .map(([, b]) => b);
  return { started, stopped };
}

/** Reloads one watched competitor (text ads + up to 20 new picture ads with AI) and records alerts. */
export async function scanCompetitor(advertiserId: string): Promise<{ started: number; stopped: number; error?: string }> {
  await connectToDatabase();
  const prevDoc = await AdvertiserProfile.findOne({ advertiserId }, "data").lean();
  const prev = (prevDoc?.data as AdvertiserProfileData | null) ?? null;
  let next: AdvertiserProfileData;
  try {
    next = await fetchAdvertiserProfile(advertiserId, prev);
  } catch (err) {
    const error = err instanceof Error ? err.message : "Could not load the advertiser.";
    await CompetitorWatch.updateOne({ advertiserId }, { $set: { lastError: error } });
    return { started: 0, stopped: 0, error };
  }

  // Read the newest unread picture ads so new stores in picture-only ads are caught too.
  const reads = { ...(next.reads ?? {}) };
  const unread = (next.imageAds ?? []).filter((a) => !reads[a.creativeId]).slice(0, 20);
  if (unread.length) {
    try {
      await readImageAds(
        unread.map((a) => a.imageUrl),
        {
          budgetMs: 25_000,
          onBatch: (batch, attempted) => {
            for (const i of attempted) reads[unread[i]!.creativeId] = imageRead(unread[i]!, batch.get(i) ?? { headline: null, displayUrl: null, store: null });
          },
        },
      );
    } catch {
      // AI limit reached — the text ads still count
    }
    next = { ...next, reads, ...summarizeReads(reads, advertiserId) };
  }

  await saveAdvertiserProfile(next); // latest profile + a history snapshot
  await CompetitorWatch.updateOne({ advertiserId }, { $set: { name: next.name, country: next.country, lastScanAt: new Date(), lastError: null } });
  if (!prev) return { started: 0, stopped: 0 }; // first read is the baseline

  const { started, stopped } = diffProfiles(prev, next);
  const alerts = [
    ...started.map((b) => ({ kind: "started" as const, b, detail: `Started advertising ${b.brand}${b.domain ? ` via ${b.domain}` : ""} — “${b.headline}”` })),
    ...stopped.map((b) => ({ kind: "stopped" as const, b, detail: `Stopped advertising ${b.brand} (last seen ${b.lastShown})` })),
  ];
  if (alerts.length) {
    await CompetitorAlert.insertMany(
      alerts.map(({ kind, b, detail }) => ({ kind, advertiserId, advertiserName: next.name, brand: b.brand, brandKey: brandKey(b.brand), detail, adUrl: b.adUrl ?? null })),
    );
  }
  return { started: started.length, stopped: stopped.length };
}

/** After a scan: a store that 2+ competitors stopped within 7 days probably started enforcing a brand-bidding ban. */
export async function recordBanSignals(): Promise<number> {
  await connectToDatabase();
  const since = new Date(Date.now() - 7 * DAY);
  const stops = await CompetitorAlert.aggregate<{ _id: string; brand: string; who: string[] }>([
    { $match: { kind: "stopped", createdAt: { $gte: since } } },
    { $group: { _id: "$brandKey", brand: { $first: "$brand" }, who: { $addToSet: "$advertiserName" } } },
    { $match: { "who.1": { $exists: true } } },
  ]);
  let created = 0;
  for (const s of stops) {
    const recent = await CompetitorAlert.exists({ kind: "ban_signal", brandKey: s._id, createdAt: { $gte: new Date(Date.now() - 14 * DAY) } });
    if (recent) continue;
    await CompetitorAlert.create({
      kind: "ban_signal",
      brand: s.brand,
      brandKey: s._id,
      detail: `${s.who.length} competitors stopped advertising ${s.brand} this week (${s.who.join(", ")}). The brand may have started enforcing a brand-bidding ban — check its terms before spending.`,
    });
    created++;
  }
  return created;
}

export type Decision = "go" | "check" | "wait" | "avoid";

export interface Opportunity {
  brand: string;
  key: string;
  advertisers: { id: string; name: string; live: boolean; runDays: number }[];
  liveCount: number;
  longestRunDays: number;
  firstShown: string;
  lastShown: string;
  ads: number;
  /** Competitors' headlines for this store, longest-running first (these work). */
  headlines: { text: string; runDays: number; adUrl: string | null; advertiser: string }[];
  check: { id: string; tone: string | null; verdict: string | null; bottomLine: string | null; domain: string; logo: string | null } | null;
  /** The store's own website when known (from your Store Check, or ads that link straight to it). */
  domain: string | null;
  banSignal: boolean;
  decision: Decision;
  reason: string;
}

const days = (a: string, b: string) => (a && b ? Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / DAY) + 1) : 0);

/** Every store any saved competitor advertises, with a Go / Check first / Wait / Avoid call. */
export async function getOpportunities(): Promise<Opportunity[]> {
  await connectToDatabase();
  const [profiles, checks, bans] = await Promise.all([
    AdvertiserProfile.find({}, "data").lean(),
    StoreCheck.find({ archived: { $ne: true } }, "name domain identity.name identity.logo score.verdict score.bottomLine").lean(),
    CompetitorAlert.find({ kind: "ban_signal", createdAt: { $gte: new Date(Date.now() - 30 * DAY) } }, "brandKey").lean(),
  ]);
  const banKeys = new Set(bans.map((b) => b.brandKey));
  const checkByKey = new Map<string, Opportunity["check"]>();
  for (const c of checks as unknown as { _id: unknown; name: string | null; domain: string; identity?: { name?: string; logo?: string | null } | null; score?: { verdict?: string; bottomLine?: { tone?: string; title?: string; detail?: string } } | null }[]) {
    const v = { id: String(c._id), tone: c.score?.bottomLine?.tone ?? null, verdict: c.score?.verdict ?? null, bottomLine: c.score?.bottomLine?.title ?? null, domain: c.domain, logo: c.identity?.logo ?? null };
    for (const n of [c.name, c.identity?.name, c.domain.split(".")[0]]) if (n && brandKey(n).length >= 3) checkByKey.set(brandKey(n), v);
  }

  const map = new Map<string, Opportunity>();
  for (const doc of profiles) {
    const p = doc.data as AdvertiserProfileData | null;
    if (!p) continue;
    const reads = p.reads ?? {};
    for (const b of brandsOf(p)) {
      const key = brandKey(b.brand);
      if (key.length < 2) continue;
      const o =
        map.get(key) ??
        ({ brand: b.brand, key, advertisers: [], liveCount: 0, longestRunDays: 0, firstShown: b.firstShown, lastShown: b.lastShown, ads: 0, headlines: [], check: checkByKey.get(key) ?? null, domain: checkByKey.get(key)?.domain ?? null, banSignal: banKeys.has(key), decision: "wait", reason: "" } satisfies Opportunity);
      const live = isLive(b, p.checkedAt);
      const run = days(b.firstShown, b.lastShown);
      if (!o.advertisers.some((a) => a.id === p.advertiserId)) o.advertisers.push({ id: p.advertiserId, name: p.name, live, runDays: run });
      o.ads += b.ads;
      o.longestRunDays = Math.max(o.longestRunDays, run);
      if (b.firstShown && b.firstShown < o.firstShown) o.firstShown = b.firstShown;
      if (b.lastShown > o.lastShown) o.lastShown = b.lastShown;
      // A read whose display link is the store's own site (direct linking) tells us its website.
      if (!o.domain) {
        for (const r of Object.values(reads)) {
          const stem = r.domain ? brandKey(r.domain.split(".")[0] ?? "") : "";
          if (r.store && brandKey(r.store) === key && stem.length >= 3 && (stem === key || stem.includes(key) || key.includes(stem))) {
            o.domain = r.domain;
            break;
          }
        }
      }
      // Every headline this advertiser used for the store.
      for (const [creativeId, r] of Object.entries(reads)) {
        if (!r.store || brandKey(r.store) !== key || !r.headline) continue;
        if (o.headlines.some((h) => h.text === r.headline)) continue;
        o.headlines.push({ text: r.headline, runDays: days(r.firstShown, r.lastShown), adUrl: `https://adstransparency.google.com/advertiser/${p.advertiserId}/creative/${creativeId}`, advertiser: p.name });
      }
      map.set(key, o);
    }
  }

  const out = [...map.values()].map((o) => {
    o.liveCount = o.advertisers.filter((a) => a.live).length;
    o.headlines.sort((a, b) => b.runDays - a.runDays);
    o.headlines = o.headlines.slice(0, 6);
    const { decision, reason } = decide(o);
    return { ...o, decision, reason };
  });
  const rank: Record<Decision, number> = { go: 0, check: 1, wait: 2, avoid: 3 };
  return out.sort((a, b) => rank[a.decision] - rank[b.decision] || b.liveCount - a.liveCount || b.longestRunDays - a.longestRunDays);
}

export function decide(o: Pick<Opportunity, "check" | "banSignal" | "liveCount" | "longestRunDays" | "advertisers">): { decision: Decision; reason: string } {
  const proven = o.longestRunDays >= 120;
  if (o.banSignal) return { decision: "avoid", reason: "Several competitors stopped together recently — likely a brand-bidding ban." };
  if (o.check?.tone === "bad") return { decision: "avoid", reason: o.check.bottomLine ?? "Your Store Checker says don't run coupon ads for it." };
  if (o.liveCount === 0) return { decision: "wait", reason: "No competitor is advertising it right now — find out why before spending." };
  if (!o.check) {
    return proven
      ? { decision: "check", reason: `Ads have run ${o.longestRunDays}+ days and are still live — usually profitable. Run a Store Check (terms, commission) before you start.` }
      : { decision: "check", reason: "Competitors just started — check the store's terms and commission first." };
  }
  if (proven) return { decision: "go", reason: `Proven: ads ran ${o.longestRunDays}+ days, ${o.liveCount} competitor${o.liveCount === 1 ? "" : "s"} still live, and your Store Check passed.` };
  return { decision: "wait", reason: "Checked, but competitors haven't run it long yet — watch for a few weeks." };
}
