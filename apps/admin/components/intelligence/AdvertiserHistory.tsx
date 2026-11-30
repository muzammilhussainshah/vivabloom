import { getAdvertiserHistory, snapshotChanges } from "@/lib/intelligence/advertiserStore";
import { Card, Pill, SectionHeader } from "@/components/intelligence/ui";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Every saved reading of this advertiser (one per refresh/scan) and what changed each time. */
export async function AdvertiserHistory({ advertiserId }: { advertiserId: string }) {
  const history = await getAdvertiserHistory(advertiserId);
  return (
    <Card>
      <SectionHeader
        title="History"
        description="Every time this advertiser was loaded or refreshed, the result is saved here — so you can see which stores they added or dropped over time."
        aside={<Pill tone="muted">{history.length} saved</Pill>}
      />
      {history.length === 0 ? (
        <p className="px-6 py-6 text-sm text-text-muted">No history yet — it starts with the next refresh.</p>
      ) : (
        <ol className="divide-y divide-border">
          {history.map((h, i) => {
            const { added, removed } = snapshotChanges(h, history[i + 1]);
            return (
              <li key={h.takenAt} className="px-6 py-3.5 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold text-text">{when(h.takenAt)}</span>
                  <span className="text-xs tabular-nums text-text-muted">
                    {h.brandCount} stores ({h.liveBrandCount} live) · {h.domainCount} websites · {h.adsLoaded} ads read{h.totalAdsLabel ? ` · ${h.totalAdsLabel} ads in total` : ""}
                  </span>
                </div>
                {i === history.length - 1 ? (
                  <p className="mt-1 text-xs text-text-muted">First saved reading.</p>
                ) : added.length || removed.length ? (
                  <div className="mt-1.5 flex flex-col gap-1 text-xs">
                    {added.length ? (
                      <p>
                        <span className="font-semibold text-emerald-700">+ {added.length} new:</span> <span className="text-text">{added.slice(0, 15).join(", ")}{added.length > 15 ? ` and ${added.length - 15} more` : ""}</span>
                      </p>
                    ) : null}
                    {removed.length ? (
                      <p>
                        <span className="font-semibold text-red-700">− {removed.length} gone:</span> <span className="text-text">{removed.slice(0, 15).join(", ")}{removed.length > 15 ? ` and ${removed.length - 15} more` : ""}</span>
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-text-muted">No change in stores.</p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
