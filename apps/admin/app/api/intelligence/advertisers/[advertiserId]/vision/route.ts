import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { AdvertiserProfile, connectToDatabase } from "@monocoupon/db";
import { imageRead, summarizeReads, type AdvertiserProfileData } from "@/lib/intelligence/adsTransparency";
import { readImageAds, VisionLimitError } from "@/lib/intelligence/adVision";
import { updateLatestSnapshot } from "@/lib/intelligence/advertiserStore";

/**
 * Reads the advertiser's still-unread picture ads with AI (Groq vision), as
 * many as fit in ~45 s, and saves the stores found. Call again until
 * `remaining` is 0. Each read is saved, so nothing is read (or paid for) twice.
 */
export const maxDuration = 60;

export async function POST(_request: NextRequest, { params }: { params: Promise<{ advertiserId: string }> }) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { advertiserId } = await params;
  if (!/^AR\d{8,30}$/.test(advertiserId)) return NextResponse.json({ error: "Invalid advertiser id" }, { status: 400 });

  await connectToDatabase();
  const profile = (await AdvertiserProfile.findOne({ advertiserId }, "data").lean())?.data as AdvertiserProfileData | null | undefined;
  if (!profile) return NextResponse.json({ error: "Load the advertiser first." }, { status: 404 });

  const reads = { ...(profile.reads ?? {}) };
  const unread = (profile.imageAds ?? []).filter((a) => !reads[a.creativeId]);
  const save = async () => {
    const data: AdvertiserProfileData = { ...profile, reads, ...summarizeReads(reads, advertiserId) };
    await AdvertiserProfile.updateOne({ advertiserId }, { $set: { data } });
  };

  let stopped: string | null = null;
  try {
    await readImageAds(
      unread.map((a) => a.imageUrl),
      {
        budgetMs: 45_000,
        onBatch: async (batch, attempted) => {
          // Ads the AI skipped are saved as empty reads so they aren't sent again.
          for (const i of attempted) reads[unread[i]!.creativeId] = imageRead(unread[i]!, batch.get(i) ?? { headline: null, displayUrl: null, store: null });
          await save();
        },
      },
    );
  } catch (err) {
    stopped = err instanceof VisionLimitError ? err.message : err instanceof Error ? err.message : "Could not read the ads.";
  }
  // The newly found stores also go into the latest history snapshot.
  await updateLatestSnapshot({ ...profile, reads, ...summarizeReads(reads, advertiserId) }).catch(() => {});
  const remaining = (profile.imageAds ?? []).filter((a) => !reads[a.creativeId]).length;
  return NextResponse.json({ ok: !stopped, stopped, remaining, total: profile.imageAds?.length ?? 0 });
}
