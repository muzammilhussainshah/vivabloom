import type { Metadata } from "next";
import { BackButton } from "@/components/ui";
import { Card, Pill, SectionHeader } from "@/components/intelligence/ui";
import { ZoomImage } from "@/components/ui/ZoomImage";
import { fetchStoreAdvertisers, searchAdvertisersByName, type AdvertiserSearchResult, type StoreAdvertisersResult } from "@/lib/intelligence/adsTransparency";
import { runLength, shortDay } from "@/lib/intelligence/adDates";
import { CountryFlag } from "@/components/intelligence/CountryFlag";
import { parseStoreInput } from "@/lib/intelligence/domain";
import { cachedLookup, staleLookup } from "@/lib/intelligence/advertiserStore";
import { timeAgo } from "@/components/intelligence/ui";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata: Metadata = { title: "Advertiser lookup · Store Checker" };

/**
 * Look up an advertiser by name, or any website (a competitor coupon site,
 * or a store you haven't checked) to see who runs Google ads landing on it.
 * Results are saved for a day (AdLookupCache); "Refresh" asks Google again,
 * and when Google is blocking, the last saved result is shown instead.
 */
export default async function AdvertiserLookupPage({ searchParams }: { searchParams: Promise<{ domain?: string; q?: string; refresh?: string }> }) {
  const sp = await searchParams;
  const raw = (sp.q ?? sp.domain ?? "").trim().slice(0, 120);
  const parsed = raw ? parseStoreInput(raw) : null;
  const domain = parsed?.kind === "url" ? parsed.domain : null;
  const nameQuery = parsed?.kind === "name" && parsed.name.length >= 2 ? parsed.name : null;

  const force = sp.refresh === "1";
  const cacheKey = domain ? `domain:${domain}` : nameQuery ? `name:${nameQuery.toLowerCase()}` : null;

  let result: StoreAdvertisersResult | null = null;
  let names: AdvertiserSearchResult | null = null;
  let error: string | null = null;
  let saved: { fetchedAt: string; fromCache: boolean; stale?: boolean } | null = null;
  if (cacheKey) {
    try {
      const hit = domain
        ? await cachedLookup(cacheKey, () => fetchStoreAdvertisers({ domain, brand: domain.split(".")[0]!, market: null }), { force })
        : await cachedLookup(cacheKey, () => searchAdvertisersByName(nameQuery!), { force });
      if (domain) result = hit.data as StoreAdvertisersResult;
      else names = hit.data as AdvertiserSearchResult;
      saved = { fetchedAt: hit.fetchedAt, fromCache: hit.fromCache };
    } catch (err) {
      error = err instanceof Error ? err.message : "Could not reach the Google Ads Transparency Center.";
      // Google is blocking or down — fall back to the last saved result, however old.
      const old = await staleLookup<StoreAdvertisersResult | AdvertiserSearchResult>(cacheKey).catch(() => null);
      if (old) {
        if (domain) result = old.data as StoreAdvertisersResult;
        else names = old.data as AdvertiserSearchResult;
        saved = { fetchedAt: old.fetchedAt, fromCache: true, stale: true };
      }
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-8 md:px-8 md:py-10">
      <BackButton href="/intelligence" label="Store Checker" />
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary">Advertiser lookup</p>
        <h1 className="mt-1 text-2xl font-bold text-text md:text-3xl">Find advertisers by name or website</h1>
        <p className="mt-1 max-w-2xl text-sm text-text-muted">
          Type an advertiser&apos;s name (e.g. <em>Zeerak Khan</em>) to see their Google Ads accounts and every store they advertise — or a website (a competitor&apos;s coupon site or any store) to see everyone whose ads land on it.
        </p>
      </header>

      <form className="flex max-w-xl gap-2">
        <input
          name="q"
          defaultValue={raw}
          placeholder="Advertiser name or website, e.g. Zeerak Khan or example.com"
          className="h-11 flex-1 rounded-xl border border-border bg-white px-4 text-sm text-text outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"
        />
        <button type="submit" className="h-11 rounded-xl bg-brand-primary px-5 text-sm font-semibold text-white hover:bg-brand-primary-hover">
          Search
        </button>
      </form>

      {raw && !domain && !nameQuery ? <p className="text-sm text-red-700">Type at least 2 letters of a name, or a website like example.com.</p> : null}
      {saved ? (
        <p className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
          <span>
            {saved.stale ? "Showing the last saved result" : saved.fromCache ? "Saved result" : "Fresh from Google"} · {timeAgo(saved.fetchedAt)}
          </span>
          <a href={`/intelligence/advertisers?q=${encodeURIComponent(raw)}&refresh=1`} className="font-semibold text-brand-primary hover:underline">
            ↻ Refresh from Google
          </a>
        </p>
      ) : null}
      {error ? (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
          <p>{error}</p>
          <p className="mt-1">
            Meanwhile you can search the same library yourself:{" "}
            <a href="https://adstransparency.google.com/?region=anywhere" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
              open Google Ads Transparency Center ↗
            </a>{" "}
            and type “{raw}” in its search box.
          </p>
        </div>
      ) : null}
      {names ? <NameResults result={names} /> : null}

      {result ? (
        <Card>
          <SectionHeader title={`Advertisers landing on ${result.domain}`} description="All countries · from the Google Ads Transparency Center" aside={<Pill tone="info">{result.advertisers.length} advertisers</Pill>} />
          {result.advertisers.length === 0 ? (
            <p className="px-6 py-8 text-sm text-text-muted">No Google ads land on {result.domain}.</p>
          ) : (
            <ul className="divide-y divide-border">
              {result.advertisers.map((a) => {
                const img = a.samples.find((s) => s.imageUrl)?.imageUrl;
                return (
                  <li key={a.id} className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <a href={`/intelligence/advertisers/${a.id}`} className="font-semibold text-text hover:text-brand-primary hover:underline">
                        {a.name}
                      </a>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-text-muted">
                        <CountryFlag code={a.country} />
                        <span>·</span>
                        <span className="tabular-nums">
                          {runLength(a.firstShown, a.lastShown)} ({shortDay(a.firstShown)} → {a.active ? "today" : shortDay(a.lastShown)})
                        </span>
                        {a.active ? <Pill tone="good">Live</Pill> : <Pill tone="muted">Stopped</Pill>}
                        <span>·</span>
                        <span className="tabular-nums">{a.adsForStore.toLocaleString()} {a.adsForStore === 1 ? "ad" : "ads"} here</span>
                        {a.totalAdsLabel ? <span className="tabular-nums">· {a.totalAdsLabel} ads overall</span> : null}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-4">
                      {img ? <ZoomImage src={img} alt={`Ad by ${a.name}`} boxClass="block h-16 w-48 overflow-hidden rounded-lg border border-border bg-white" imgClass="h-full w-full object-contain" /> : null}
                      <a href={`/intelligence/advertisers/${a.id}`} className="text-sm font-semibold text-brand-primary hover:underline">
                        Profile →
                      </a>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      ) : null}
    </div>
  );
}

/** Accounts matching a name, grouped by identical verified name + country (usually one person or company). */
function NameResults({ result }: { result: AdvertiserSearchResult }) {
  const groups = new Map<string, { name: string; country: string | null; accounts: AdvertiserSearchResult["accounts"] }>();
  for (const a of result.accounts) {
    const key = `${a.name.trim().toLowerCase()}|${a.country ?? ""}`;
    const g = groups.get(key) ?? { name: a.name, country: a.country, accounts: [] };
    g.accounts.push(a);
    groups.set(key, g);
  }
  const list = [...groups.values()].sort((a, b) => sum(b.accounts) - sum(a.accounts));

  return (
    <Card>
      <SectionHeader
        title={`Advertisers named “${result.query}”`}
        description="Google Ads accounts whose verified name matches. Accounts with exactly the same name and country are grouped — usually the same person or company."
        aside={<Pill tone="info">{result.accounts.length} accounts</Pill>}
      />
      {result.similarSpellings?.length ? (
        <p className="border-b border-border bg-amber-50 px-6 py-3 text-sm text-amber-900">
          No advertiser is spelled exactly “{result.query}”. Showing similar spellings:{" "}
          {result.similarSpellings.map((v, i) => (
            <span key={v}>
              {i ? ", " : ""}
              <a href={`/intelligence/advertisers?q=${encodeURIComponent(v)}`} className="font-semibold underline-offset-2 hover:underline">
                {v}
              </a>
            </span>
          ))}
        </p>
      ) : null}
      {list.length === 0 ? (
        <p className="px-6 py-8 text-sm text-text-muted">No advertiser has that name, even with similar spellings. Try another part of the name (e.g. the surname), or the company name.</p>
      ) : (
        <ul className="divide-y divide-border">
          {list.map((g) => {
            const ids = g.accounts.slice(0, 10).map((a) => a.id);
            return (
              <li key={`${g.name}|${g.country}`} className="px-6 py-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-semibold text-text">{g.name}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-text-muted">
                      <CountryFlag code={g.country} />
                      <span>·</span>
                      <span>
                        {g.accounts.length} account{g.accounts.length === 1 ? "" : "s"}
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">about {sum(g.accounts).toLocaleString()} {sum(g.accounts) === 1 ? "ad" : "ads"} in total</span>
                    </p>
                  </div>
                  <a
                    href={g.accounts.length === 1 ? `/intelligence/advertisers/${ids[0]}` : `/intelligence/advertisers/group?ids=${ids.join(",")}`}
                    className="inline-flex h-9 shrink-0 items-center rounded-[10px] bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-primary-hover"
                  >
                    See all their stores →
                  </a>
                </div>
                {g.accounts.length > 1 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {g.accounts.map((a) => (
                      <a key={a.id} href={`/intelligence/advertisers/${a.id}`} className="rounded-lg border border-border px-2.5 py-1 text-xs text-text-muted hover:border-brand-primary hover:text-brand-primary">
                        <span className="font-mono">…{a.id.slice(-6)}</span> · {a.totalAdsLabel ?? "?"} {a.totalAdsLabel === "1" ? "ad" : "ads"}
                      </a>
                    ))}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {result.domains.length ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-border bg-surface/60 px-6 py-3 text-xs text-text-muted">
          <span>Websites with this name:</span>
          {result.domains.map((d) => (
            <a key={d} href={`/intelligence/advertisers?q=${encodeURIComponent(d)}`} className="rounded-md bg-white px-2 py-0.5 font-medium text-text ring-1 ring-border hover:text-brand-primary">
              {d}
            </a>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

const sum = (accounts: AdvertiserSearchResult["accounts"]) => accounts.reduce((n, a) => n + (a.totalAdsMax ?? 0), 0);
