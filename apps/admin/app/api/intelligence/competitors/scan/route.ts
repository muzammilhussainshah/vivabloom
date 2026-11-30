import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { recordBanSignals, scanCompetitor } from "@/lib/intelligence/competitors";

/**
 * Scans ONE watched competitor ({ advertiserId }) — the page calls this one by
 * one with pauses so Google isn't flooded — or, with { finish: true }, looks
 * for stores several competitors stopped together (ban signals).
 */
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { advertiserId?: unknown; finish?: unknown };
  if (body.finish === true) return NextResponse.json({ ok: true, banSignals: await recordBanSignals() });
  const id = typeof body.advertiserId === "string" ? body.advertiserId : "";
  if (!/^AR\d{8,30}$/.test(id)) return NextResponse.json({ error: "Invalid advertiser id" }, { status: 400 });
  const r = await scanCompetitor(id);
  return NextResponse.json({ ok: !r.error, ...r }, { status: r.error ? 502 : 200 });
}
