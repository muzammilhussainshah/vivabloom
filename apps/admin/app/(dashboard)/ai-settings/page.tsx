import type { Metadata } from "next";
import { AiSettingsForm } from "./AiSettingsForm";
import { KeySetForm } from "./KeySetForm";
import { getAiModelOverrides } from "@/lib/ai/overrides";
import { activeKeySet, KEY_SETS } from "@/lib/ai/keys";

export const metadata: Metadata = { title: "AI Models" };
export const dynamic = "force-dynamic";

export default async function AiSettingsPage() {
  const [overrides, active] = await Promise.all([getAiModelOverrides(), activeKeySet()]);
  // Only whether each key exists is sent to the browser — never the keys themselves.
  const sets = KEY_SETS.map((s) => ({
    id: s.id,
    label: s.label,
    groq: Boolean(process.env[`GROQ_API_KEY_${s.id.toUpperCase()}`] || process.env.GROQ_API_KEY),
    tavily: Boolean(process.env[`TAVILY_API_KEY_${s.id.toUpperCase()}`] || process.env.TAVILY_API_KEY),
  }));

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-semibold">AI Models</h1>
      <KeySetForm sets={sets} active={active} />
      <AiSettingsForm overrides={overrides} />
    </div>
  );
}
