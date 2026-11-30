import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { apiModel, getClient, groqParams } from "@/lib/ai/openai";
import { AI_MODELS } from "@/lib/ai/prompts";

/**
 * "Write my ad copy": Google Search ad headlines/descriptions for a store,
 * informed by the competitor headlines that have run longest (they work) but
 * worded differently so the ad stands out. Uses the admin's ad-copy AI model.
 */
export const maxDuration = 60;

const HEADLINE_MAX = 30;
const DESCRIPTION_MAX = 90;

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { brand?: unknown; headlines?: unknown };
  const brand = typeof body.brand === "string" ? body.brand.trim().slice(0, 60) : "";
  const theirs = Array.isArray(body.headlines) ? body.headlines.filter((h): h is string => typeof h === "string").map((h) => h.slice(0, 160)).slice(0, 8) : [];
  if (!brand) return NextResponse.json({ error: "No store given." }, { status: 400 });

  const model = AI_MODELS.text.adCopy;
  const prompt = [
    `Write Google Search ads for a coupon website promoting the store "${brand}" (people searching "${brand} coupon", "${brand} promo code", "${brand} discount code").`,
    theirs.length ? `Competitors' headlines that have run the longest (they work — learn from them, but do NOT copy them):\n${theirs.map((h) => `- ${h}`).join("\n")}` : "",
    `The current year is ${new Date().getFullYear()} — if you mention a year, use this one.`,
    `Rules: every headline at most ${HEADLINE_MAX} characters, every description at most ${DESCRIPTION_MAX} characters. Include "${brand}" in at least 5 headlines.`,
    "Stand out from the competitors: verified/updated today, real savings, free shipping or extra offers, clear call to action. No fake claims, no ALL CAPS, no exclamation marks in headlines.",
    'Reply with JSON only: {"headlines": string[10], "descriptions": string[4]}',
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const res = await getClient(model).chat.completions.create({
      model: apiModel(model),
      temperature: 0.7,
      max_tokens: 2500,
      ...groqParams(model),
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "You are an expert Google Ads copywriter for coupon and deal websites. You follow character limits exactly." },
        { role: "user", content: prompt },
      ],
    });
    const parsed = JSON.parse(res.choices[0]?.message.content ?? "{}") as { headlines?: unknown; descriptions?: unknown };
    const clean = (v: unknown, max: number) =>
      (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter((x) => x && x.length <= max);
    const headlines = [...new Set(clean(parsed.headlines, HEADLINE_MAX))].slice(0, 10);
    const descriptions = [...new Set(clean(parsed.descriptions, DESCRIPTION_MAX))].slice(0, 4);
    if (!headlines.length) return NextResponse.json({ error: "The AI didn't return usable headlines — try again." }, { status: 502 });
    return NextResponse.json({ headlines, descriptions });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not write the ad copy." }, { status: 502 });
  }
}
