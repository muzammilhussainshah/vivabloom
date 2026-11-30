import type { Metadata } from "next";
import { BackButton } from "@/components/ui";
import { Card, Pill, SectionHeader } from "@/components/intelligence/ui";
import { ZoomImage } from "@/components/ui/ZoomImage";
import { fetchStoreAdvertisers, type StoreAdvertisersResult } from "@/lib/intelligence/adsTransparency";
import { runLength, shortDay } from "@/lib/intelligence/adDates";
import { CountryFlag } from "@/components/intelligence/CountryFlag";
import { parseStoreInput } from "@/lib/intelligence/domain";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata: Metadata = { title: "Advertiser lookup · Store Checker" };

/**
 * Look up any website (a competitor coupon site, or a store you haven't
 * checked) and see who runs Google ads that land on it. Live, free, not saved.
 */
export default async function AdvertiserLookupPage({ searchParams }: { searchParams: Promise<{ domain?: string }> }) {
  const raw = ((await searchParams).domain ?? "").trim();
  const parsed = raw ? parseStoreInput(raw) : null;
  const domain = parsed?.kind === "url" ? parsed.domain : null;

  let result: StoreAdvertisersResult | null = null;
  let error: string | null = null;
  if (domain) {
    try {
      result = await fetchStoreAdvertisers({ domain, brand: domain.split(".")[0]!, market: null });
    } catch (err) {
      error = err instanceof Error ? err.message : "Could not reach the Google Ads Transparency Center.";
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-8 md:px-8 md:py-10">
      <BackButton href="/intelligence" label="Store Checker" />
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary">Advertiser lookup</p>
        <h1 className="mt-1 text-2xl font-bold text-text md:text-3xl">Who runs Google ads for a website?</h1>
        <p className="mt-1 max-w-2xl text-sm text-text-muted">
          Enter a competitor&apos;s coupon site or any store. You&apos;ll see every advertiser whose ads land on it, worldwide — with verified names, countries and how long they&apos;ve been running.
        </p>
      </header>

      <form className="flex max-w-xl gap-2">
        <input
          name="domain"
          defaultValue={raw}
          placeholder="e.g. competitor-coupons.com"
          className="h-11 flex-1 rounded-xl border border-border bg-white px-4 text-sm text-text outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"
        />
        <button type="submit" className="h-11 rounded-xl bg-brand-primary px-5 text-sm font-semibold text-white hover:bg-brand-primary-hover">
          Search
        </button>
      </form>

      {raw && !domain ? <p className="text-sm text-red-700">Enter a website address like example.com.</p> : null}
      {error ? <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p> : null}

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
