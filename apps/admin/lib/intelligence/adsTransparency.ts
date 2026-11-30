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
  samples: { creativeId: string; imageUrl: string | null; firstShown: string; lastShown: string; url: string; headline?: string | null }[];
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
  /** Text ads whose script could be read (domains/brands come only from these). */
  textAdsRead?: number;
  /** Websites their text ads link to, most ads first. */
  domains: { domain: string; ads: number; firstShown: string; lastShown: string }[];
  /** Stores/brands named in their ad headlines ("35% Off Polymaker Discounts" -> Polymaker). Absent on profiles saved before this existed. */
  brands?: { brand: string; ads: number; firstShown: string; lastShown: string; headline: string; domain: string | null; /** The example ad on Google (opens from the report/PDF). */ adUrl?: string }[];
  /** Every ad read so far, by creative id (text ads on load, picture ads via AI). */
  reads?: Record<string, AdRead>;
  /** Their picture-only ads (newest first); the ones not in `reads` are still unread. */
  imageAds?: { creativeId: string; imageUrl: string; firstShown: string; lastShown: string }[];
  /** Other accounts registered under the exact same name. */
  otherAccounts: { id: string; totalAdsLabel: string | null }[];
  samples: StoreAdvertiser["samples"];
  checkedAt: string;
}

type Json = Record<string, unknown>;

async function rpc(path: string, body: unknown, timeoutMs = 15_000, retry = true): Promise<Json> {
  const res = await fetch(`${BASE}${path}?authuser=`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": UA, origin: "https://adstransparency.google.com", referer: "https://adstransparency.google.com/" },
    body: `f.req=${encodeURIComponent(JSON.stringify(body))}`,
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (res.status === 429 && retry) {
    // Too many requests in a short time — wait a moment and try once more.
    await new Promise((r) => setTimeout(r, 2_500));
    return rpc(path, body, timeoutMs, false);
  }
  if (res.status === 429) throw new Error("Google has paused searches from this server for a while (too many in a short time). It usually clears in 15–60 minutes — try again then.");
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

function decodeScript(script: string): string {
  return script
    .replace(/\\x([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\u([0-9a-f]{4})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\+/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"');
}

/**
 * What a text ad says, read from the script Google uses to draw it: the
 * display domain and its text lines (headline first, then descriptions and
 * extensions). Empty for image/video ads.
 */
export function readTextAd(script: string): { domain: string | null; texts: string[] } {
  const text = decodeScript(script);
  let domain: string | null = null;
  const texts: string[] = [];
  const add = (raw: string) => {
    const v = raw.replace(BIDI, "").replace(/\s+/g, " ").trim();
    if (!v || texts.includes(v)) return;
    const d = DOMAIN_RE.exec(v.toLowerCase().replace(/\/$/, ""));
    if (d) {
      domain ??= d[1]!.replace(/^www\./, "");
      return;
    }
    const urlish = /^(https?:\/\/|www\.)/i.test(v) || (/\//.test(v) && !/ /.test(v));
    if (!urlish && /[a-z]{2}/i.test(v) && !/[{};=]|function|window|Rendering Service/.test(v)) texts.push(v);
  };
  for (const m of text.matchAll(/>([^<>]{3,220})</g)) add(m[1]!);
  for (const m of text.matchAll(/⁦([^⁩<>]{2,220})⁩/g)) add(m[1]!);
  return { domain, texts };
}

/** The display domain of a text ad (see readTextAd). */
export function displayDomainFromScript(script: string): string | null {
  return readTextAd(script).domain;
}

const OFFER_WORDS = "promo codes?|coupon codes?|discount codes?|voucher codes?|discounts?|promos?|promotions?|coupons?|codes?|deals?|vouchers?|offers?|sale";
const BRAND_PATTERNS = [
  // "35% Off Polymaker Discounts - …", "Up To 80% Off Rebellious Fashion Promos"
  new RegExp(`(?:today |now |up to |save |get |extra )*(?:\\d{1,3}%|[$£€]\\d+(?:\\.\\d+)?) off (?:on |at |all )?(.{2,40}?) (?:${OFFER_WORDS})\\b`, "i"),
  // "Polymaker Promo Code 2026", "Nike Coupon Codes"
  /^(.{2,40}?) (?:promo|coupon|discount|voucher) codes?\b/i,
  // "Coupon code polymaker", "Promo codes for Nike"
  /^(?:coupon|promo|discount|voucher) codes? (?:for |at )?(.{2,40})$/i,
  // "Claim Your Polymaker Code"
  /^(?:claim|get|grab|unlock) (?:your |the )?(.{2,40}?) (?:code|coupon|discount|deal)s?\b/i,
];
const NOT_BRANDS = /^(your|our|the|all|top|best|huge|mega|big|fresh|latest|today'?s?|verified|exclusive|extra|new|free|any|online|store|stores|brand|brands|favou?rite brands?|everything|sitewide|site wide|your order|first order|\d+)$/i;

/** Words that mean the match is deal wording, not a store ("Find Verified Codes", "Mega Deals"). */
const GENERIC_WORDS = /\b(verified|deals?|savings?|codes?|coupons?|discounts?|promos?|offers?|vouchers?|sales?|shop now|order|favou?rite|brands?)\b/i;

/** The store/brand a coupon-style ad is for ("35% Off Polymaker Discounts" → "Polymaker"), or null. */
export function brandFromAdText(texts: string[]): string | null {
  for (const t of texts) {
    for (const re of BRAND_PATTERNS) {
      const m = re.exec(t.trim());
      const raw = m?.[1]?.replace(/^(?:the|all|on|at)\s+/i, "").replace(/[-–—:|,.!]+$/, "").trim();
      if (!raw || raw.length < 2 || NOT_BRANDS.test(raw) || GENERIC_WORDS.test(raw) || /^\d/.test(raw) || raw.split(" ").length > 4) continue;
      // Title-case only all-lowercase matches ("coupon code polymaker"); keep brand styling like "iCarsoft".
      return raw === raw.toLowerCase() ? raw.replace(/\b([a-z])/g, (c) => c.toUpperCase()) : raw;
    }
  }
  return null;
}

export interface AdRead {
  source: "text" | "image";
  headline: string | null;
  store: string | null;
  domain: string | null;
  firstShown: string;
  lastShown: string;
}

/** The store for one ad: our headline parser first (deterministic), then the AI's answer if it isn't deal wording. */
export function storeForRead(headline: string | null, aiStore: string | null, otherTexts: string[] = []): string | null {
  const parsed = brandFromAdText([headline, ...otherTexts].filter((t): t is string => Boolean(t)));
  if (parsed) return parsed;
  if (!aiStore) return null;
  const s = aiStore.replace(/\s+/g, " ").trim();
  if (s.length < 2 || s.split(" ").length > 5 || NOT_BRANDS.test(s) || GENERIC_WORDS.test(s) || DOMAIN_RE.test(s.toLowerCase())) return null;
  return s;
}

/** Websites and stores across every ad read so far (text and picture ads). */
export function summarizeReads(reads: Record<string, AdRead>, advertiserId?: string): Pick<AdvertiserProfileData, "domains" | "brands"> {
  type Row = { ads: number; firstShown: string; lastShown: string };
  const bump = <T extends Row>(map: Map<string, T>, key: string, init: T, r: AdRead) => {
    const row = map.get(key) ?? init;
    row.ads++;
    if (r.firstShown && r.firstShown < row.firstShown) row.firstShown = r.firstShown;
    if (r.lastShown > row.lastShown) row.lastShown = r.lastShown;
    map.set(key, row);
  };
  const byDomain = new Map<string, { domain: string } & Row>();
  const byBrand = new Map<string, { brand: string; headline: string; domain: string | null; adUrl?: string } & Row>();
  for (const [creativeId, r] of Object.entries(reads)) {
    if (r.domain) bump(byDomain, r.domain, { domain: r.domain, ads: 0, firstShown: r.firstShown, lastShown: r.lastShown }, r);
    if (r.store) bump(byBrand, norm(r.store), { brand: r.store, headline: r.headline ?? "", domain: r.domain, ...(advertiserId ? { adUrl: creativeUrl(advertiserId, creativeId) } : {}), ads: 0, firstShown: r.firstShown, lastShown: r.lastShown }, r);
  }
  return {
    domains: [...byDomain.values()].sort((a, b) => b.ads - a.ads),
    brands: [...byBrand.values()].sort((a, b) => b.ads - a.ads || b.lastShown.localeCompare(a.lastShown)),
  };
}

function domainOf(displayUrl: string | null): string | null {
  const d = displayUrl ? DOMAIN_RE.exec(displayUrl.toLowerCase().replace(/^https?:\/\//, "").split("/")[0] ?? "") : null;
  return d ? d[1]!.replace(/^www\./, "") : null;
}

/** Turns an AI read of a picture ad into an AdRead. */
export function imageRead(ad: { firstShown: string; lastShown: string }, r: { headline: string | null; displayUrl: string | null; store: string | null }): AdRead {
  return { source: "image", headline: r.headline, store: storeForRead(r.headline, r.store), domain: domainOf(r.displayUrl), firstShown: ad.firstShown, lastShown: ad.lastShown };
}

/**
 * An advertiser's profile: who they are and which websites/stores their ads
 * are for. Text ads are read here; picture ads are listed in `imageAds` and
 * read separately with AI (see adVision.ts) — reads from `previous` are kept.
 */
export async function fetchAdvertiserProfile(advertiserId: string, previous?: AdvertiserProfileData | null): Promise<AdvertiserProfileData> {
  const [info, ads] = await Promise.all([advertiserInfo(advertiserId), searchCreatives({ "13": { "1": [advertiserId] } }, null, 2)]);
  const name = info.name ?? ads[0]?.advertiserName ?? "Unknown advertiser";
  const accounts = name ? await accountsNamed(name).catch(() => []) : [];
  const self = accounts.find((a) => a.id === advertiserId);

  const reads: Record<string, AdRead> = {};
  // Keep picture-ad reads from the last load (they cost AI tokens), with fresh dates.
  const byId = new Map(ads.map((a) => [a.creativeId, a]));
  for (const [id, r] of Object.entries(previous?.reads ?? {})) {
    const a = byId.get(id);
    if (r.source === "image" && a) reads[id] = { ...r, firstShown: a.firstShown, lastShown: a.lastShown };
  }

  // Read up to 80 of their text ads: display domain + headline (→ the store the ad is for).
  const textAds = ads.filter((a) => a.previewScript).slice(0, 80);
  const read = await pool(textAds, 6, async (a) => {
    const res = await fetch(a.previewScript!, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(10_000), cache: "no-store" });
    return res.ok ? readTextAd(await res.text()) : null;
  });
  textAds.forEach((a, i) => {
    const r = read[i];
    if (!r) return;
    const headline = r.texts.find((t) => brandFromAdText([t])) ?? r.texts[0] ?? null;
    reads[a.creativeId] = { source: "text", headline, store: storeForRead(headline, null, r.texts), domain: r.domain, firstShown: a.firstShown, lastShown: a.lastShown };
  });

  const sorted = [...ads].sort((a, b) => b.lastShown.localeCompare(a.lastShown));
  const first = ads.reduce((m, a) => (a.firstShown && a.firstShown < m ? a.firstShown : m), "9999");
  return {
    advertiserId,
    name,
    country: info.country ?? self?.country ?? null,
    totalAdsLabel: self?.totalAdsLabel ?? null,
    adsLoaded: ads.length,
    textAdsRead: read.filter(Boolean).length,
    firstShown: first === "9999" ? null : first,
    lastShown: sorted[0]?.lastShown ?? null,
    ...summarizeReads(reads, advertiserId),
    reads,
    imageAds: sorted.filter((a) => a.imageUrl && !a.previewScript).map((a) => ({ creativeId: a.creativeId, imageUrl: a.imageUrl!, firstShown: a.firstShown, lastShown: a.lastShown })),
    otherAccounts: accounts.filter((a) => a.id !== advertiserId && norm(a.name) === norm(name)).map((a) => ({ id: a.id, totalAdsLabel: a.totalAdsLabel })),
    samples: sorted.slice(0, 8).map((a) => ({ creativeId: a.creativeId, imageUrl: a.imageUrl, firstShown: a.firstShown, lastShown: a.lastShown, url: creativeUrl(advertiserId, a.creativeId), headline: reads[a.creativeId]?.headline ?? null })),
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

export interface AdvertiserSearchResult {
  query: string;
  accounts: { id: string; name: string; country: string | null; totalAdsLabel: string | null; totalAdsMax: number | null }[];
  /** Websites whose name matches the query (each opens the domain lookup). */
  domains: string[];
  /** Set when nothing matched the exact spelling and these similar spellings were used instead (e.g. "zareek" → "zeerak"). */
  similarSpellings?: string[];
}

type Account = AdvertiserSearchResult["accounts"][number];

/** Name searches are cached for 10 minutes so repeat searches don't hit Google again (it blocks bursts). */
const suggestionCache = new Map<string, { at: number; value: { accounts: Account[]; domains: string[] } }>();

async function suggestions(query: string): Promise<{ accounts: Account[]; domains: string[] }> {
  const key = query.trim().toLowerCase();
  const hit = suggestionCache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.value;
  const value = await fetchSuggestions(query);
  suggestionCache.set(key, { at: Date.now(), value });
  if (suggestionCache.size > 500) suggestionCache.delete(suggestionCache.keys().next().value!);
  return value;
}

async function fetchSuggestions(query: string): Promise<{ accounts: Account[]; domains: string[] }> {
  const json = await rpc("SearchService/SearchSuggestions", { "1": query, "2": 25, "3": 25 });
  const rows = (json["1"] as Json[] | undefined) ?? [];
  const accounts = rows
    .map((s) => s["1"] as Json | undefined)
    .filter((a): a is Json => Boolean(a) && typeof a!["2"] === "string")
    .map((a) => ({
      id: a["2"] as string,
      name: String(a["1"] ?? ""),
      country: typeof a["3"] === "string" ? a["3"] : null,
      totalAdsLabel: rangeLabel(get(a, "4", "2")),
      totalAdsMax: Number(get(a, "4", "2", "2")) || null,
    }));
  const domains = rows.map((s) => get(s, "2", "1")).filter((d): d is string => typeof d === "string");
  return { accounts, domains };
}

/** "Zareek" → "zrk": consonants only, doubled letters collapsed — equal for spellings of the same sound. */
export function consonantSkeleton(word: string): string {
  return word
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/[aeiouy]/g, "")
    .replace(/(.)\1+/g, "$1");
}

const VOWEL_OPTIONS = ["a", "e", "ee", "i", "aa", "o", "u"];

/**
 * Other ways to spell a transliterated name with the same consonants
 * ("zareek" → "zeerak", "zarak", "zerak", …), most common vowels first.
 * Only the first two vowel groups are varied, so the list stays short.
 */
export function spellingVariants(word: string, max = 30): string[] {
  const w = word.toLowerCase();
  const parts = w.match(/[aeiouy]+|[^aeiouy]+/g) ?? [w];
  const vowelIdx = parts.map((p, i) => (/^[aeiouy]+$/.test(p) ? i : -1)).filter((i) => i >= 0).slice(0, 2);
  if (!vowelIdx.length) return [];
  let combos: string[][] = [parts];
  for (const idx of vowelIdx) {
    combos = combos.flatMap((c) => VOWEL_OPTIONS.map((v) => c.map((p, i) => (i === idx ? v : p))));
  }
  // Most likely mistakes first: the two vowel sounds swapped ("zareek" → "zeerak"), then one vowel changed, then both.
  const swapped = vowelIdx.length === 2 ? [parts.map((p, i) => (i === vowelIdx[0] ? parts[vowelIdx[1]!]! : i === vowelIdx[1] ? parts[vowelIdx[0]!]! : p)).join("")] : [];
  const changed = (v: string) => vowelIdx.filter((i) => (v.match(/[aeiouy]+|[^aeiouy]+/g) ?? [])[i] !== parts[i]).length;
  const rest = combos.map((c) => c.join("")).sort((a, b) => changed(a) - changed(b));
  return [...new Set([...swapped, ...rest])].filter((v) => v !== w).slice(0, max);
}

/**
 * Advertisers (and websites) whose name matches `query`, e.g. "Zeerak Khan" —
 * the same suggestions as the Transparency Center search box, which only
 * matches exact word starts. When nothing matches, similar spellings of the
 * longest word are tried ("zareek" finds "Zeerak"). Up to 25 accounts,
 * biggest first.
 */
export async function searchAdvertisersByName(query: string): Promise<AdvertiserSearchResult> {
  const exact = await suggestions(query);
  const sortBySize = (a: Account[]) => a.sort((x, y) => (y.totalAdsMax ?? 0) - (x.totalAdsMax ?? 0));
  if (exact.accounts.length) return { query, accounts: sortBySize(exact.accounts), domains: exact.domains };

  const words = query.trim().split(/\s+/);
  const target = [...words].sort((a, b) => b.length - a.length)[0] ?? "";
  const skeleton = consonantSkeleton(target);
  if (target.length < 3 || skeleton.length < 2) return { query, accounts: [], domains: exact.domains };

  // Gentle on Google: 3 spellings at a time, most likely first, stopping once some match.
  const variants = spellingVariants(target, 15);
  const byId = new Map<string, Account>();
  const used = new Set<string>();
  for (let i = 0; i < variants.length && byId.size === 0; i += 3) {
    const results = await pool(variants.slice(i, i + 3), 3, async (v) => ({ v, r: await suggestions(words.map((w) => (w === target ? v : w)).join(" ")) }));
    for (const res of results) {
      if (!res) continue;
      for (const a of res.r.accounts) {
        // Keep only names that really contain a word spelled like the query word.
        if (!a.name.split(/\s+/).some((w) => consonantSkeleton(w) === skeleton)) continue;
        byId.set(a.id, a);
        used.add(res.v);
      }
    }
  }
  return {
    query,
    accounts: sortBySize([...byId.values()]).slice(0, 25),
    domains: exact.domains,
    similarSpellings: [...used].slice(0, 8),
  };
}
