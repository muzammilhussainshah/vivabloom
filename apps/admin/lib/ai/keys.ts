import { connectToDatabase, SiteSetting } from "@monocoupon/db";

/**
 * Named sets of free-tier API keys (Groq + Tavily), one per account. The
 * admin picks the active set on the AI Models page, so when one account's free
 * limits run out the whole app switches to another without a restart.
 *
 * Everything lives only in apps/admin/.env.local (never in the database or
 * the code): a set `<ID>` is declared by `AI_KEYSET_<ID>_LABEL` (shown in the
 * admin — the account's email) with `GROQ_API_KEY_<ID>` / `TAVILY_API_KEY_<ID>`.
 * The plain `GROQ_API_KEY` / `TAVILY_API_KEY` are the fallback.
 */
export type KeySetId = string;

const LABEL_RE = /^AI_KEYSET_([A-Z0-9]+)_LABEL$/;

/** Key sets declared in the environment, in .env order; a single "default" set when none are. */
export function keySets(): { id: KeySetId; label: string }[] {
  const sets = Object.entries(process.env)
    .map(([name, value]) => {
      const m = LABEL_RE.exec(name);
      return m && value?.trim() ? { id: m[1]!.toLowerCase(), label: value.trim() } : null;
    })
    .filter((s): s is { id: string; label: string } => Boolean(s));
  return sets.length ? sets : [{ id: "default", label: "Default keys" }];
}

export function isKeySet(v: unknown): v is KeySetId {
  return typeof v === "string" && keySets().some((s) => s.id === v);
}

let cache: { at: number; value: KeySetId } | null = null;

/** The active key set (cached for a few seconds; a switch takes effect almost immediately). */
export async function activeKeySet(): Promise<KeySetId> {
  if (cache && Date.now() - cache.at < 5_000) return cache.value;
  let value: KeySetId = keySets()[0]!.id;
  try {
    await connectToDatabase();
    const doc = await SiteSetting.findOne({ key: "main" }, "aiKeySet").lean();
    const raw = (doc as { aiKeySet?: unknown } | null)?.aiKeySet;
    if (isKeySet(raw)) value = raw;
  } catch {
    // fall back to the first set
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

/** Usage is tracked per account ("groq:<set>"); with no sets declared it stays in the plain "groq" bucket. */
export function groqUsageBucket(set: KeySetId): string {
  return set === "default" ? "groq" : `groq:${set}`;
}

export function keySetLabel(set: KeySetId): string {
  return keySets().find((s) => s.id === set)?.label ?? set;
}
