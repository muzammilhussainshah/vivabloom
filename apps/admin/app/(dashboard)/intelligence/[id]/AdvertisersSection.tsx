import type { StoreCheckView } from "@/lib/intelligence/types";
import { advertiserRole, regionName, type StoreAdvertiser } from "@/lib/intelligence/adsTransparency";
import { CountryFlag } from "@/components/intelligence/CountryFlag";
import { runLength, shortDay } from "@/lib/intelligence/adDates";
import { ApiLoadButton } from "@/components/intelligence/ApiLoadButton";
import { ZoomImage } from "@/components/ui/ZoomImage";
import { Card, Pill, SectionHeader, timeAgo } from "@/components/intelligence/ui";
import { findCouponAdvertisers, type CouponAdvertiser } from "@/lib/intelligence/couponAdvertisers";

/**
 * Who runs Google ads that land on this store — the store itself and the
 * affiliates who bid on its brand and link straight to it — from the free,
 * public Google Ads Transparency Center.
 */
export async function AdvertisersSection({ check }: { check: StoreCheckView }) {
  const d = check.adIntel;
  // Coupon sites that advertise this store by name (their ads point to their own site).
  const couponSites = await findCouponAdvertisers(
    [check.name, check.identity?.name, check.domain.split(".")[0]],
    d?.advertisers.map((a) => a.id) ?? [],
  ).catch(() => []);
  const endpoint = `/api/intelligence/check/${check.id}/advertisers`;
  const affiliates = d?.advertisers.filter((a) => advertiserRole(a, d.advertisers) === "affiliate") ?? [];
  const activeAffiliates = affiliates.filter((a) => a.active);

  return (
    <Card id="advertisers">
      <SectionHeader
        title="Who's advertising this store"
        description="Everyone running Google ads that land on this store's website — usually the store itself plus affiliates bidding on its brand. Free data from the Google Ads Transparency Center."
        aside={
          d ? (
            <Pill tone={activeAffiliates.length >= 3 ? "warn" : activeAffiliates.length > 0 ? "info" : "good"}>
              {activeAffiliates.length + couponSites.filter((c) => c.live).length} active now · {d.advertisers.length + couponSites.length} total
            </Pill>
          ) : undefined
        }
      />
      {!d ? (
        <div className="flex flex-col items-start gap-3 px-5 py-6 md:px-6">
          <p className="max-w-2xl text-sm text-text-muted">
            See which advertisers (with their verified names and countries) run ads for this store, since when, how many ads, and what the ads look like. Takes about 5 seconds, free.
          </p>
          <ApiLoadButton endpoint={endpoint} label="Find advertisers" busyLabel="Searching Google's ad library…" />
        </div>
      ) : null}
      {d && d.advertisers.length === 0 ? (
        <>
          <div className="px-5 py-8 text-sm md:px-6">
            <p className="font-semibold text-text">No Google ads land on {d.domain} {d.region ? `in ${regionName(d.region)}` : ""}</p>
            <p className="mt-1 text-text-muted">Nobody — not even the store — is running ads that link straight to it.{couponSites.length ? " Coupon sites do advertise it by name — see below." : " If the program allows brand bidding, the field is open."}</p>
          </div>
        </>
      ) : null}
      {d && d.advertisers.length > 0 ? (
        <>
          <Verdict affiliates={affiliates} active={activeAffiliates} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-y border-border bg-surface/60 text-left text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                  <th className="px-5 py-2.5 md:px-6">Advertiser</th>
                  <th className="px-3 py-2.5">Running</th>
                  <th className="px-3 py-2.5 text-right">Ads for this store</th>
                  <th className="px-3 py-2.5 text-right">All their ads</th>
                  <th className="px-3 py-2.5">Example ad</th>
                  <th className="px-5 py-2.5 md:px-6" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {d.advertisers.map((a) => (
                  <Row key={a.id} a={a} role={advertiserRole(a, d.advertisers)} fromId={check.id} />
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-border px-5 py-3 text-xs text-text-muted md:px-6">
            This table lists ads that link <strong className="text-text">straight to {d.domain}</strong> (direct linking). Coupon sites that send people to their own site first are listed below.
          </p>
        </>
      ) : null}
      {d || couponSites.length ? <CouponSites rows={couponSites} fromId={check.id} storeName={check.name ?? check.domain} /> : null}
      {d ? <Footer check={check} /> : null}
    </Card>
  );
}

function Verdict({ affiliates, active }: { affiliates: StoreAdvertiser[]; active: StoreAdvertiser[] }) {
  const longest = [...affiliates].sort((a, b) => Date.parse(a.firstShown || "9999") - Date.parse(b.firstShown || "9999"))[0];
  const tone = active.length >= 3 ? "border-amber-200 bg-amber-50" : active.length > 0 ? "border-sky-200 bg-sky-50" : "border-emerald-200 bg-emerald-50";
  const headline =
    active.length >= 3
      ? `Crowded — ${active.length} affiliates are advertising this store right now`
      : active.length > 0
        ? `${active.length} affiliate${active.length === 1 ? " is" : "s are"} advertising this store right now`
        : affiliates.length > 0
          ? "No affiliate is advertising right now"
          : "Only the store itself advertises";
  const detail =
    active.length >= 3
      ? "Expect higher CPCs on the brand + coupon keywords. Check the program terms carefully — so many bidders often means brand bidding is tolerated, but it can also lead to a crackdown."
      : active.length > 0
        ? "Some competition on the brand keywords. Their ads show what wording works for this store."
        : affiliates.length > 0
          ? `Affiliates ran ads before but stopped${longest ? ` (the longest ran ${runLength(longest.firstShown, longest.lastShown)})` : ""}. Check whether the store started enforcing a brand-bidding ban.`
          : "No affiliates are bidding with direct links. If the program allows it, the brand keywords are an open field.";
  return (
    <div className={`mx-4 my-4 rounded-xl border px-4 py-3.5 md:mx-6 ${tone}`}>
      <p className="text-sm font-semibold text-text">{headline}</p>
      <p className="mt-0.5 text-sm leading-relaxed text-text">{detail}</p>
    </div>
  );
}

function Row({ a, role, fromId }: { a: StoreAdvertiser; role: ReturnType<typeof advertiserRole>; fromId: string }) {
  const sample = a.samples.find((s) => s.imageUrl) ?? a.samples[0];
  return (
    <tr className="align-top transition-colors hover:bg-surface/50">
      <td className="px-5 py-3.5 md:px-6">
        <a href={`/intelligence/advertisers/${a.id}?from=${encodeURIComponent(`/intelligence/${fromId}`)}`} className="font-semibold text-text hover:text-brand-primary hover:underline">
          {a.name}
        </a>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
          <CountryFlag code={a.country} />
          {role === "store" ? (
            <Pill tone="muted">Store&apos;s own account</Pill>
          ) : role === "probably_store" ? (
            <span title="Most of the ads, running for over a year — usually the store itself or its agency">
              <Pill tone="muted">Probably the store / its agency</Pill>
            </span>
          ) : (
            <Pill tone="info">Affiliate / reseller</Pill>
          )}
        </div>
      </td>
      <td className="px-3 py-3.5">
        <div className="flex items-center gap-2">
          <span className="whitespace-nowrap font-semibold tabular-nums text-text">{runLength(a.firstShown, a.lastShown)}</span>
          {a.active ? <Pill tone="good">Live</Pill> : <Pill tone="muted">Stopped</Pill>}
        </div>
        <p className="mt-0.5 whitespace-nowrap text-xs tabular-nums text-text-muted">
          {shortDay(a.firstShown)} → {a.active ? "today" : shortDay(a.lastShown)}
        </p>
      </td>
      <td className="px-3 py-3.5 text-right font-semibold tabular-nums text-text">{a.adsForStore.toLocaleString()}</td>
      <td className="px-3 py-3.5 text-right tabular-nums text-text-muted">{a.totalAdsLabel ?? "—"}</td>
      <td className="px-3 py-3.5">
        {sample?.imageUrl ? (
          <ZoomImage src={sample.imageUrl} alt={`Ad by ${a.name}`} boxClass="block h-14 w-40 overflow-hidden rounded-lg border border-border bg-white" imgClass="h-full w-full object-contain object-left-top" />
        ) : sample ? (
          <a href={sample.url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-brand-primary hover:underline">
            View text ad on Google ↗
          </a>
        ) : (
          <span className="text-xs text-text-muted">—</span>
        )}
        {a.samples.length > 1 ? (
          <a href={sample?.url ?? "#"} target="_blank" rel="noopener noreferrer" className="mt-1 block text-[11px] text-text-muted hover:underline">
            +{a.samples.length - 1} more on Google ↗
          </a>
        ) : null}
      </td>
      <td className="px-5 py-3.5 text-right md:px-6">
        <a href={`/intelligence/advertisers/${a.id}?from=${encodeURIComponent(`/intelligence/${fromId}`)}`} className="whitespace-nowrap text-sm font-semibold text-brand-primary hover:underline">
          Profile →
        </a>
      </td>
    </tr>
  );
}

function Footer({ check }: { check: StoreCheckView }) {
  const d = check.adIntel!;
  return (
    <div className="flex flex-col gap-3 border-t border-border bg-surface/60 px-5 py-3 text-xs text-text-muted sm:flex-row sm:items-center sm:justify-between md:px-6">
      <form action="/intelligence/advertisers" className="flex items-center gap-2" data-print-hide>
        <input type="hidden" name="from" value={`/intelligence/${check.id}`} />
        <label htmlFor="adv-lookup" className="shrink-0">
          Look up an advertiser or site:
        </label>
        <input id="adv-lookup" name="q" placeholder="Name or competitor-site.com" className="h-8 w-56 rounded-lg border border-border bg-white px-2.5 text-xs text-text outline-none focus:border-brand-primary" />
        <button type="submit" className="h-8 rounded-lg border border-border bg-white px-3 font-semibold text-text hover:bg-surface">
          Search
        </button>
      </form>
      <p className="flex shrink-0 items-center gap-2">
        <span>
          Google Ads Transparency Center · {regionName(d.region)} · updated {timeAgo(d.checkedAt)}
        </span>
        <ApiLoadButton endpoint={`/api/intelligence/check/${check.id}/advertisers`} label="↻ Refresh" busyLabel="Refreshing…" variant="link" />
      </p>
    </div>
  );
}

/** Coupon-site advertisers (from advertiser profiles saved in our database) that name this store in their ads. */
function CouponSites({ rows, fromId, storeName }: { rows: CouponAdvertiser[]; fromId: string; storeName: string }) {
  return (
    <div className="border-t border-border">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pb-2 pt-4 md:px-6">
        <p className="text-sm font-semibold text-text">
          Coupon sites advertising {storeName} <span className="font-normal text-text-muted">· {rows.length}</span>
        </p>
        <p className="text-xs text-text-muted">From advertisers you&apos;ve looked up — their ads name this store but link to their own site.</p>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-text-muted md:px-6">
          None found among the advertisers you&apos;ve looked up yet. Look up competitors (Find an advertiser) and read their picture ads — anyone advertising this store will show up here.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-y border-border bg-surface/60 text-left text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <th className="px-5 py-2.5 md:px-6">Advertiser</th>
                <th className="px-3 py-2.5">Running</th>
                <th className="px-3 py-2.5 text-right">Ads</th>
                <th className="px-3 py-2.5">Their headline · coupon site</th>
                <th className="px-5 py-2.5 md:px-6" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((c) => (
                <tr key={c.advertiserId} className="align-top transition-colors hover:bg-surface/50">
                  <td className="px-5 py-3.5 md:px-6">
                    <a href={`/intelligence/advertisers/${c.advertiserId}?from=${encodeURIComponent(`/intelligence/${fromId}`)}`} className="font-semibold text-text hover:text-brand-primary hover:underline">
                      {c.name}
                    </a>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
                      <CountryFlag code={c.country} />
                      <Pill tone="info">Coupon site</Pill>
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="flex items-center gap-2">
                      <span className="whitespace-nowrap font-semibold tabular-nums text-text">{runLength(c.firstShown, c.lastShown)}</span>
                      {c.live ? <Pill tone="good">Live</Pill> : <Pill tone="muted">Stopped</Pill>}
                    </div>
                    <p className="mt-0.5 text-xs tabular-nums text-text-muted">
                      {shortDay(c.firstShown)} → {c.live ? "today" : shortDay(c.lastShown)}
                    </p>
                  </td>
                  <td className="px-3 py-3.5 text-right font-semibold tabular-nums text-text">{c.ads}</td>
                  <td className="max-w-md px-3 py-3.5">
                    {c.adUrl ? (
                      <a href={c.adUrl} target="_blank" rel="noopener noreferrer" className="text-text hover:text-brand-primary hover:underline">
                        “{c.headline}” <span className="text-brand-primary">↗</span>
                      </a>
                    ) : (
                      <span className="text-text">“{c.headline}”</span>
                    )}
                    {c.via ? (
                      <p className="mt-0.5 text-xs text-text-muted">
                        via{" "}
                        <a href={`https://${c.via}`} target="_blank" rel="noopener noreferrer" className="hover:text-brand-primary hover:underline">
                          {c.via}
                        </a>
                      </p>
                    ) : null}
                  </td>
                  <td className="px-5 py-3.5 text-right md:px-6">
                    <a href={`/intelligence/advertisers/${c.advertiserId}?from=${encodeURIComponent(`/intelligence/${fromId}`)}`} className="whitespace-nowrap text-sm font-semibold text-brand-primary hover:underline">
                      Profile →
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
