import { connectToDatabase, SiteSetting } from "@monocoupon/db";

/**
 * Named sets of free-tier API keys (Groq + Tavily). The admin picks the active
 * set on the AI Models page, so when one account's free limits run out the
 * whole app switches to the other without a restart.
 *
 * Keys live only in apps/admin/.env.local as `GROQ_API_KEY_<SET>` /
 * `TAVILY_API_KEY_<SET>` (never in the database); the plain `GROQ_API_KEY` /
 * `TAVILY_API_KEY` are the fallback when a set has no key of its own.
 */
export const KEY_SETS = [
  { id: "abdullah", label: "Abdullah AI keys" },
  { id: "muzammil", label: "Muzammil AI keys" },
] as const;
export type KeySetId = (typeof KEY_SETS)[number]["id"];
export const DEFAULT_KEY_SET: KeySetId = "abdullah";

export function isKeySet(v: unknown): v is KeySetId {
  return KEY_SETS.some((s) => s.id === v);
}

let cache: { at: number; value: KeySetId } | null = null;

/** The active key set (cached for a few seconds; a switch takes effect almost immediately). */
export async function activeKeySet(): Promise<KeySetId> {
  if (cache && Date.now() - cache.at < 5_000) return cache.value;
  let value: KeySetId = DEFAULT_KEY_SET;
  try {
    await connectToDatabase();
    const doc = await SiteSetting.findOne({ key: "main" }, "aiKeySet").lean();
    const raw = (doc as { aiKeySet?: unknown } | null)?.aiKeySet;
    if (isKeySet(raw)) value = raw;
  } catch {
    // fall back to the default set
  }
  cache = { at: Date.now(), value };
  return value;
}

export function clearKeySetCache() {
  cache = null;
}

/** The env key for a service in a given set, falling back to the plain variable. */
export function envKeyFor(service: "GROQ" | "TAVILY", set: KeySetId): string | null {
  return process.env[`${service}_API_KEY_${set.toUpperCase()}`] || process.env[`${service}_API_KEY`] || null;
}

export async function groqKey(): Promise<{ key: string | null; set: KeySetId }> {
  const set = await activeKeySet();
  return { key: envKeyFor("GROQ", set), set };
}

export async function tavilyKey(): Promise<{ key: string | null; set: KeySetId }> {
  const set = await activeKeySet();
  return { key: envKeyFor("TAVILY", set), set };
}

/** Usage is tracked per account: the default set keeps the historical "groq" bucket. */
export function groqUsageBucket(set: KeySetId): string {
  return set === DEFAULT_KEY_SET ? "groq" : `groq:${set}`;
}

export function keySetLabel(set: KeySetId): string {
  return KEY_SETS.find((s) => s.id === set)?.label ?? set;
}
