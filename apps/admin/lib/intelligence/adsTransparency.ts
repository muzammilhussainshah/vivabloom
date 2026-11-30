/**
 * Google Ads Transparency Center (adstransparency.google.com) — Google's free,
 * public library of every ad shown on Google, with the advertiser's verified
 * name and country and each ad's first/last shown dates.
 *
 * There is no official API: these are the same JSON-RPC calls the public site
 * makes. They can change without notice, so every caller treats a failure as
 * "no data" and results are saved (on the report / AdvertiserProfile) instead
 * of being fetched on every page view.
 *
 * Field numbers below were mapped by hand from live responses (Nov 2026).
 */

const BASE = "https://adstransparency.google.com/anji/_/rpc/";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

/** Google geo criterion ids used as Transparency Center regions. */
export const REGION_IDS: Record<string, number> = {
  us: 2840, gb: 2826, ca: 2124, au: 2036, de: 2276, fr: 2250, ae: 2784, sa: 2682, it: 2380, es: 2724, nl: 2528, ie: 2372, nz: 2554,
};
const REGION_CODES: Record<number, string> = Object.fromEntries(Object.entries(REGION_IDS).map(([k, v]) => [v, k.toUpperCase()]));

export interface AdCreative {
  advertiserId: string;
  creativeId: string;
  advertiserName: string;
  /** 1 = text/image ad rendered as a picture, 2 = image, 3 = video (as reported by Google). */
  format: number;
  firstShown: string;
  lastShown: string;
  /** Static picture of the ad, when Google archived one. */
  imageUrl: string | null;
  /** Script Google uses to draw text ads (holds the display domain / business name). */
  previewScript: string | null;
  /** Landing domain — only present when searching by domain. */
  domain: string | null;
  /** How many ads this advertiser has for the searched domain. */
  advertiserAdCount: number | null;
}

export interface StoreAdvertiser {
  id: string;
  name: string;
  /** Country the advertiser verified with Google (ISO-2), when known. */
  country: string | null;
  /** Ads this advertiser ran pointing to the store. */
  adsForStore: number;
  firstShown: string;
  lastShown: string;
  /** Last shown within the past 3 days. */
  active: boolean;
  /** The store's own account (name matches the brand). */
  likelyStore: boolean;
  /** Up to 4 example ads, newest first. */
  samples: { creativeId: string; imageUrl: string | null; firstShown: string; lastShown: string; url: string }[];
  /** Total ads across everything they advertise, e.g. "3,000–4,000". */
  totalAdsLabel: string | null;
}

export interface StoreAdvertisersResult {
  source: "google_ads_transparency";
  checkedAt: string;
  domain: string;
  region: string | null;
  totalAdsSeen: number;
  advertisers: StoreAdvertiser[];
}

export interface AdvertiserProfileData {
  advertiserId: string;
  name: string;
  country: string | null;
  totalAdsLabel: string | null;
  /** Ads loaded for this profile (the newest ones). */
  adsLoaded: number;
  firstShown: string | null;
  lastShown: string | null;
  /** Websites/brands found in their text ads, most ads first. */
  domains: { domain: string; ads: number; firstShown: string; lastShown: string }[];
  /** Other accounts registered under the exact same name. */
  otherAccounts: { id: string; totalAdsLabel: string | null }[];
  samples: StoreAdvertiser["samples"];
  checkedAt: string;
}

type Json = Record<string, unknown>;

async function rpc(path: string, body: unknown, timeoutMs = 15_000): Promise<Json> {
  const res = await fetch(`${BASE}${path}?authuser=`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": UA, origin: "https://adstransparency.google.com", referer: "https://adstransparency.google.com/" },
    body: `f.req=${encodeURIComponent(JSON.stringify(body))}`,
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Google Ads Transparency Center answered ${res.status}. Try again in a minute.`);
  return JSON.parse(await res.text()) as Json;
}

const day = (secs: unknown) => (secs ? new Date(Number(secs) * 1000).toISOString().slice(0, 10) : "");
const get = (o: unknown, ...path: string[]): unknown => path.reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Json)[k] : undefined), o);

export function parseCreative(c: Json): AdCreative | null {
  const advertiserId = c["1"];
  const creativeId = c["2"];
  if (typeof advertiserId !== "string" || typeof creativeId !== "string") return null;
  const imgHtml = get(c, "3", "3", "2");
  const imageUrl = typeof imgHtml === "string" ? (/src="([^"]+)"/.exec(imgHtml)?.[1] ?? null) : null;
  const script = get(c, "3", "1", "4");
  return {
    advertiserId,
    creativeId,
    advertiserName: typeof c["12"] === "string" ? c["12"] : "Unknown advertiser",
    format: typeof c["4"] === "number" ? c["4"] : 0,
    firstShown: day(get(c, "6", "1")),
    lastShown: day(get(c, "7", "1")),
    imageUrl,
    previewScript: typeof script === "string" ? script : null,
    domain: typeof c["14"] === "string" ? c["14"] : null,
    advertiserAdCount: typeof c["13"] === "number" ? c["13"] : null,
  };
}

/** Pages through SearchCreatives (100 per page). */
async function searchCreatives(filter: Json, region: number | null, maxPages: number): Promise<AdCreative[]> {
  const out: AdCreative[] = [];
  let token: unknown = null;
  for (let page = 0; page < maxPages; page++) {
    const body: Json = { "2": 100, "3": filter, "7": region ? { "1": 1, "2": 30, "3": region } : { "1": 1, "2": 30 } };
    if (token) body["4"] = token;
    const json = await rpc("SearchService/SearchCreatives", body);
    for (const raw of (json["1"] as Json[] | undefined) ?? []) {
      const c = parseCreative(raw);
      if (c) out.push(c);
    }
    token = json["2"];
    if (!token) break;
  }
  return out;
}

export function creativeUrl(advertiserId: string, creativeId: string, region?: string | null): string {
  return `https://adstransparency.google.com/advertiser/${advertiserId}/creative/${creativeId}${region ? `?region=${region.toUpperCase()}` : ""}`;
}

function rangeLabel(r: unknown): string | null {
  const lo = Number(get(r, "1"));
  const hi = Number(get(r, "2"));
  if (!Number.isFinite(lo) || !lo) return null;
  return lo === hi || !Number.isFinite(hi) ? lo.toLocaleString("en-US") : `${lo.toLocaleString("en-US")}–${hi.toLocaleString("en-US")}`;
}

/** Verified name + country of an advertiser account. */
async function advertiserInfo(id: string): Promise<{ name: string | null; country: string | null }> {
  const json = await rpc("LookupService/GetAdvertiserById", { "1": id, "3": { "1": 1 } });
  const a = json["1"] as Json | undefined;
  return { name: typeof a?.["2"] === "string" ? a["2"] : null, country: typeof a?.["3"] === "string" ? a["3"] : null };
}

/** Accounts registered under a name, with their total ad counts. */
async function accountsNamed(name: string): Promise<{ id: string; name: string; country: string | null; totalAdsLabel: string | null; totalAdsMax: number | null }[]> {
  const json = await rpc("SearchService/SearchSuggestions", { "1": name, "2": 10, "3": 10 });
  return ((json["1"] as Json[] | undefined) ?? [])
    .map((s) => s["1"] as Json | undefined)
    .filter((a): a is Json => Boolean(a) && typeof a!["2"] === "string")
    .map((a) => ({ id: a["2"] as string, name: String(a["1"] ?? ""), country: typeof a["3"] === "string" ? a["3"] : null, totalAdsLabel: rangeLabel(get(a, "4", "2")), totalAdsMax: Number(get(a, "4", "2", "2")) || null }));
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Runs `fn` over `items` with at most `limit` in flight; failures become null. */
async function pool<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<(R | null)[]> {
  const out: (R | null)[] = new Array(items.length).fill(null);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        try {
          out[i] = await fn(items[i]!);
        } catch {
          out[i] = null;
        }
      }
    }),
  );
  return out;
}

/**
 * Everyone who ran Google ads that land on the store's domain — the store
 * itself and affiliates who "direct link" on its brand keywords.
 */
export async function fetchStoreAdvertisers(opts: { domain: string; brand: string; market?: string | null }): Promise<StoreAdvertisersResult> {
  const market = opts.market?.toLowerCase() ?? null;
  const region = market ? (REGION_IDS[market] ?? null) : null;
  const creatives = await searchCreatives({ "12": { "1": opts.domain, "2": true } }, region, 3);

  const groups = new Map<string, AdCreative[]>();
  for (const c of creatives) groups.set(c.advertiserId, [...(groups.get(c.advertiserId) ?? []), c]);

  const brandKey = norm(opts.brand);
  const domainKey = norm(opts.domain.split(".")[0] ?? "");
  const now = Date.now();
  const advertisers: StoreAdvertiser[] = [...groups.entries()].map(([id, ads]) => {
    const sorted = [...ads].sort((a, b) => b.lastShown.localeCompare(a.lastShown));
    const firstShown = ads.reduce((m, a) => (a.firstShown && a.firstShown < m ? a.firstShown : m), "9999");
    const lastShown = sorted[0]?.lastShown ?? "";
    const name = ads[0]!.advertiserName;
    const nameKey = norm(name);
    return {
      id,
      name,
      country: null,
      adsForStore: Math.max(ads[0]!.advertiserAdCount ?? 0, ads.length),
      firstShown: firstShown === "9999" ? "" : firstShown,
      lastShown,
      active: Boolean(lastShown) && now - Date.parse(lastShown) < 3 * 86_400_000,
      likelyStore: (brandKey.length >= 4 && nameKey.includes(brandKey)) || (domainKey.length >= 4 && nameKey.includes(domainKey)),
      samples: sorted.slice(0, 4).map((a) => ({ creativeId: a.creativeId, imageUrl: a.imageUrl, firstShown: a.firstShown, lastShown: a.lastShown, url: creativeUrl(id, a.creativeId, market) })),
      totalAdsLabel: null,
    };
  });

  // Country + overall ad count for the first 15 advertisers (one small call each).
  const top = advertisers.sort((a, b) => Number(b.active) - Number(a.active) || b.adsForStore - a.adsForStore).slice(0, 15);
  await pool(top, 4, async (a) => {
    const info = await advertiserInfo(a.id);
    a.country = info.country;
    const match = (await accountsNamed(a.name)).find((x) => x.id === a.id);
    // Google's overall count is sometimes stale/low; never show fewer ads overall than we just saw for this store.
    a.totalAdsLabel = match?.totalAdsLabel && (match.totalAdsMax ?? 0) >= a.adsForStore ? match.totalAdsLabel : null;
  });

  return { source: "google_ads_transparency", checkedAt: new Date().toISOString(), domain: opts.domain, region: market, totalAdsSeen: creatives.length, advertisers: top };
}

const BIDI = /[⁦-⁩]/g;
const DOMAIN_RE = /^(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})$/i;

/**
 * The display domain of a text ad, read from the script Google uses to draw
 * it (it wraps the domain in Unicode direction marks). Null for image/video
 * ads or when the script can't be read.
 */
export function displayDomainFromScript(script: string): string | null {
  const text = script
    .replace(/\\x([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\u([0-9a-f]{4})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  for (const m of text.matchAll(/⁦([^⁩<>]{3,80})⁩/g)) {
    const v = m[1]!.replace(BIDI, "").replace(/\\+$/, "").trim().toLowerCase();
    const d = DOMAIN_RE.exec(v);
    if (d) return d[1]!.replace(/^www\./, "");
  }
  return null;
}

/** An advertiser's profile: who they are and which websites/stores their ads are for. */
export async function fetchAdvertiserProfile(advertiserId: string): Promise<AdvertiserProfileData> {
  const [info, ads] = await Promise.all([advertiserInfo(advertiserId), searchCreatives({ "13": { "1": [advertiserId] } }, null, 2)]);
  const name = info.name ?? ads[0]?.advertiserName ?? "Unknown advertiser";
  const accounts = name ? await accountsNamed(name).catch(() => []) : [];
  const self = accounts.find((a) => a.id === advertiserId);

  // Read the display domain of up to 60 of their text ads.
  const textAds = ads.filter((a) => a.previewScript).slice(0, 60);
  const domains = await pool(textAds, 6, async (a) => {
    const res = await fetch(a.previewScript!, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(10_000), cache: "no-store" });
    return res.ok ? displayDomainFromScript(await res.text()) : null;
  });
  const byDomain = new Map<string, { domain: string; ads: number; firstShown: string; lastShown: string }>();
  textAds.forEach((a, i) => {
    const d = domains[i];
    if (!d) return;
    const row = byDomain.get(d) ?? { domain: d, ads: 0, firstShown: a.firstShown, lastShown: a.lastShown };
    row.ads++;
    if (a.firstShown && a.firstShown < row.firstShown) row.firstShown = a.firstShown;
    if (a.lastShown > row.lastShown) row.lastShown = a.lastShown;
    byDomain.set(d, row);
  });

  const sorted = [...ads].sort((a, b) => b.lastShown.localeCompare(a.lastShown));
  const first = ads.reduce((m, a) => (a.firstShown && a.firstShown < m ? a.firstShown : m), "9999");
  return {
    advertiserId,
    name,
    country: info.country ?? self?.country ?? null,
    totalAdsLabel: self?.totalAdsLabel ?? null,
    adsLoaded: ads.length,
    firstShown: first === "9999" ? null : first,
    lastShown: sorted[0]?.lastShown ?? null,
    domains: [...byDomain.values()].sort((a, b) => b.ads - a.ads),
    otherAccounts: accounts.filter((a) => a.id !== advertiserId && norm(a.name) === norm(name)).map((a) => ({ id: a.id, totalAdsLabel: a.totalAdsLabel })),
    samples: sorted.slice(0, 8).map((a) => ({ creativeId: a.creativeId, imageUrl: a.imageUrl, firstShown: a.firstShown, lastShown: a.lastShown, url: creativeUrl(advertiserId, a.creativeId) })),
    checkedAt: new Date().toISOString(),
  };
}

export const regionName = (code: string | null) => (code ? (REGION_CODES[REGION_IDS[code.toLowerCase()] ?? 0] ?? code.toUpperCase()) : "All countries");

export type AdvertiserRole = "store" | "probably_store" | "affiliate";

/**
 * Who an advertiser probably is, relative to the others on the same store:
 * its name matches the brand → the store; otherwise the account with by far
 * the most ads that has run for over a year (and no name match exists) is
 * probably the store or its agency; everyone else is an affiliate/reseller.
 */
export function advertiserRole(a: StoreAdvertiser, all: StoreAdvertiser[]): AdvertiserRole {
  if (a.likelyStore) return "store";
  if (all.some((x) => x.likelyStore)) return "affiliate";
  const total = all.reduce((n, x) => n + x.adsForStore, 0);
  const top = [...all].sort((x, y) => y.adsForStore - x.adsForStore)[0];
  const days = a.firstShown && a.lastShown ? (Date.parse(a.lastShown) - Date.parse(a.firstShown)) / 86_400_000 : 0;
  return top?.id === a.id && total > 0 && a.adsForStore / total >= 0.5 && days >= 365 ? "probably_store" : "affiliate";
}
