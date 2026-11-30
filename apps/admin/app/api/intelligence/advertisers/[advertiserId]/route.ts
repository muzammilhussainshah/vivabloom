import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { AdvertiserProfile, connectToDatabase } from "@monocoupon/db";
import { fetchAdvertiserProfile, type AdvertiserProfileData } from "@/lib/intelligence/adsTransparency";
import { saveAdvertiserProfile } from "@/lib/intelligence/advertiserStore";

/** Loads (or refreshes) an advertiser's profile from the Google Ads Transparency Center and caches it (picture-ad reads are kept). */
export const maxDuration = 60;

export async function POST(_request: NextRequest, { params }: { params: Promise<{ advertiserId: string }> }) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { advertiserId } = await params;
  if (!/^AR\d{8,30}$/.test(advertiserId)) return NextResponse.json({ error: "Invalid advertiser id" }, { status: 400 });
  try {
    await connectToDatabase();
    const previous = (await AdvertiserProfile.findOne({ advertiserId }, "data").lean())?.data as AdvertiserProfileData | null | undefined;
    const data = await fetchAdvertiserProfile(advertiserId, previous);
    await saveAdvertiserProfile(data); // latest profile + a history snapshot
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not load the advertiser." }, { status: 502 });
  }
}
