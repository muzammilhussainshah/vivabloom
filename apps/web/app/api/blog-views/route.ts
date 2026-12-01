import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase, BlogPost } from "@monocoupon/db";
import { blogViewEventSchema } from "@monocoupon/validation";
import { checkRateLimit } from "@/lib/rateLimit";

const OK = (views?: number) => NextResponse.json(views === undefined ? { ok: true } : { ok: true, views });

// Blog-view beacon. Fired only from a blog post's own read page (type
// "blog"): +1 per real pageview. The old type "category" (a mocked random
// bump fired from store pages) is still accepted by the schema but ignored,
// because inflated counts are fake social proof. Counts are internal-only and
// never shown on the public site. Same fire-and-forget contract as
// /api/track and /api/engagement: never surfaces an error, a 4xx, or added
// latency.
export async function POST(request: NextRequest) {
  if (process.env.NODE_ENV !== "production" && process.env.TRACK_IN_DEV !== "1") return OK();

  let body: unknown;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return OK();
  }

  const parsed = blogViewEventSchema.safeParse(body);
  if (!parsed.success) return OK();

  const rawIp =
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null;

  const rate = await checkRateLimit(`blog-views:${rawIp ?? "unknown"}`, {
    name: "blog-views",
    requests: 60,
    window: "60 s",
  });
  if (!rate.allowed) return OK();

  const deviceId = request.cookies.get("mc_did")?.value ?? null;
  const sessionId = request.cookies.get("mc_sid")?.value ?? null;
  if (!deviceId || !sessionId) return OK();

  try {
    await connectToDatabase();

    if (parsed.data.type === "blog") {
      const updated = await BlogPost.findOneAndUpdate(
        { slug: parsed.data.id, status: "published" },
        { $inc: { views: 1 } },
        { new: true, projection: "views" }
      ).lean();
      return OK(updated?.views);
    }
    // type "category" (legacy mocked bump) is intentionally ignored.
  } catch (err) {
    console.error("Blog view increment failed", err);
  }

  return OK();
}
