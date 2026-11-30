import sharp from "sharp";
import { getClient } from "@/lib/ai/openai";
import { parseRateLimit } from "@/lib/ai/usage";

/**
 * Reads picture-only Google ads (the Transparency Center archives most search
 * ads as images) with a vision model on Groq.
 *
 * To stay inside Groq's small per-minute token budget, only the top strip of
 * each ad (display link + headline) is kept, shrunk, and up to ADS_PER_SHEET
 * strips are stacked into ONE picture with "AD n" labels — one request reads
 * them all (~200 tokens per ad instead of ~1,900).
 */

export const AD_VISION_MODEL = `groq/${process.env.AD_VISION_MODEL || "qwen/qwen3.8-27b"}`;
const ADS_PER_SHEET = 10;
const STRIP_W = 460;
const STRIP_H = 120;
const LABEL_H = 26;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export interface ImageAdRead {
  headline: string | null;
  displayUrl: string | null;
  store: string | null;
}

export class VisionLimitError extends Error {
  constructor(
    message: string,
    readonly daily: boolean,
  ) {
    super(message);
  }
}

async function strip(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(10_000), cache: "no-store" });
    if (!res.ok) return null;
    const resized = await sharp(Buffer.from(await res.arrayBuffer())).resize({ width: STRIP_W }).toBuffer({ resolveWithObject: true });
    return await sharp(resized.data).extract({ left: 0, top: 0, width: STRIP_W, height: Math.min(STRIP_H, resized.info.height) }).toBuffer();
  } catch {
    return null;
  }
}

/** Stacks the strips into one labelled JPEG; returns which input index each label number refers to. */
async function sheet(urls: string[]): Promise<{ image: Buffer; labels: number[] } | null> {
  const strips = await Promise.all(urls.map(strip));
  const parts: { input: Buffer; top: number; left: number }[] = [];
  const labels: number[] = [];
  let y = 0;
  for (const [i, s] of strips.entries()) {
    if (!s) continue;
    labels.push(i);
    const h = (await sharp(s).metadata()).height ?? STRIP_H;
    parts.push({ input: Buffer.from(`<svg width="${STRIP_W}" height="${LABEL_H}"><rect width="100%" height="100%" fill="#111"/><text x="8" y="18" font-size="15" font-family="Arial" fill="#fff">AD ${labels.length}</text></svg>`), top: y, left: 0 });
    y += LABEL_H;
    parts.push({ input: s, top: y, left: 0 });
    y += h + 4;
  }
  if (!labels.length) return null;
  const image = await sharp({ create: { width: STRIP_W, height: y, channels: 3, background: "#ffffff" } }).composite(parts).jpeg({ quality: 80 }).toBuffer();
  return { image, labels };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
function headerSeconds(v: string | null): number {
  const m = v?.match(/(?:(\d+)m)?([\d.]+)s/);
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : 0;
}

/**
 * Reads up to `urls.length` ads (any number — sent ADS_PER_SHEET at a time),
 * pausing when the per-minute budget runs low and stopping after `budgetMs`.
 * Returns reads by input index. Throws VisionLimitError when Groq's daily
 * limit is reached (partial results are passed to `onBatch` first).
 */
export async function readImageAds(urls: string[], opts: { budgetMs: number; onBatch?: (reads: Map<number, ImageAdRead>, attempted: number[]) => Promise<void> | void }): Promise<Map<number, ImageAdRead>> {
  const started = Date.now();
  const out = new Map<number, ImageAdRead>();
  const client = getClient(AD_VISION_MODEL);
  for (let from = 0; from < urls.length; from += ADS_PER_SHEET) {
    if (Date.now() - started > opts.budgetMs) break;
    const chunk = urls.slice(from, from + ADS_PER_SHEET);
    const s = await sheet(chunk);
    if (!s) {
      // None of these pictures could be downloaded — mark them attempted so they aren't retried forever.
      await opts.onBatch?.(new Map(), chunk.map((_, i) => from + i));
      continue;
    }
    const prompt =
      `This image stacks ${s.labels.length} Google search ads, each under a black "AD n" label. ` +
      `Reply with JSON only: {"ads":[{"n":1,"headline":string,"displayUrl":string|null,"store":string|null}]}. ` +
      `"headline" is the blue title line. "store" is the brand or shop the coupon/deal is for (never the coupon website itself); null if the ad names no store.`;
    let data: { choices: { message: { content: string | null } }[] };
    let response: Response;
    try {
      ({ data, response } = await client.chat.completions
        .create({
          model: AD_VISION_MODEL.slice("groq/".length),
          temperature: 0,
          max_tokens: 1200,
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: `data:image/jpeg;base64,${s.image.toString("base64")}` } }] }],
        })
        .withResponse());
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const limit = parseRateLimit(message);
      if ((err as { status?: number }).status === 429) {
        if (limit.kind === "day") throw new VisionLimitError("Groq's daily limit for reading ad pictures is used up — try again tomorrow.", true);
        const ms = Math.min(limit.waitMs ?? 20_000, 30_000);
        if (Date.now() - started + ms > opts.budgetMs) break;
        await wait(ms);
        from -= ADS_PER_SHEET; // retry this chunk
        continue;
      }
      throw err;
    }
    const batch = new Map<number, ImageAdRead>();
    try {
      const parsed = JSON.parse(data.choices[0]?.message.content ?? "{}") as { ads?: { n?: number; headline?: string | null; displayUrl?: string | null; store?: string | null }[] };
      for (const a of parsed.ads ?? []) {
        const idx = typeof a.n === "number" ? s.labels[a.n - 1] : undefined;
        if (idx == null) continue;
        const clean = (v: unknown) => (typeof v === "string" && v.trim() && v.trim().toLowerCase() !== "null" ? v.trim().slice(0, 200) : null);
        batch.set(from + idx, { headline: clean(a.headline), displayUrl: clean(a.displayUrl), store: clean(a.store) });
      }
    } catch {
      // unreadable answer — skip this batch
    }
    for (const [k, v] of batch) out.set(k, v);
    await opts.onBatch?.(batch, chunk.map((_, i) => from + i));

    // Stay under the per-minute token budget.
    const remaining = Number(response.headers.get("x-ratelimit-remaining-tokens") ?? "99999");
    if (remaining < 2500 && from + ADS_PER_SHEET < urls.length) {
      const ms = Math.ceil(headerSeconds(response.headers.get("x-ratelimit-reset-tokens")) * 1000) + 500;
      if (Date.now() - started + ms > opts.budgetMs) break;
      await wait(ms);
    }
  }
  return out;
}
