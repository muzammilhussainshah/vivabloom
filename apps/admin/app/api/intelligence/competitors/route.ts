import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { AdvertiserProfile, CompetitorWatch, connectToDatabase } from "@monocoupon/db";

/** Watch / unwatch competitor advertiser accounts: { ids: string[], watch: boolean }. */
export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { ids?: unknown; watch?: unknown };
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === "string" && /^AR\d{8,30}$/.test(x)).slice(0, 20) : [];
  if (!ids.length) return NextResponse.json({ error: "No advertiser given." }, { status: 400 });
  await connectToDatabase();
  if (body.watch === false) {
    await CompetitorWatch.deleteMany({ advertiserId: { $in: ids } });
    return NextResponse.json({ ok: true });
  }
  const profiles = await AdvertiserProfile.find({ advertiserId: { $in: ids } }, "advertiserId name data.country").lean();
  for (const id of ids) {
    const p = profiles.find((x) => x.advertiserId === id) as { name?: string | null; data?: { country?: string | null } } | undefined;
    await CompetitorWatch.updateOne(
      { advertiserId: id },
      { $setOnInsert: { advertiserId: id, addedBy: session.user.id ?? null }, $set: { name: p?.name ?? null, country: p?.data?.country ?? null } },
      { upsert: true },
    );
  }
  return NextResponse.json({ ok: true });
}
