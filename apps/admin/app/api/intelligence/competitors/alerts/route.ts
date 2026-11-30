import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { CompetitorAlert, connectToDatabase } from "@monocoupon/db";

/** Marks every competitor alert as seen. */
export async function POST() {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await connectToDatabase();
  await CompetitorAlert.updateMany({ seen: false }, { $set: { seen: true } });
  return NextResponse.json({ ok: true });
}
