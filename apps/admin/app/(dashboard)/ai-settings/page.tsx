import type { Metadata } from "next";
import { AiSettingsForm } from "./AiSettingsForm";
import { KeySetForm } from "./KeySetForm";
import { getAiModelOverrides } from "@/lib/ai/overrides";
import { activeKeySet, envKeyFor, keySets } from "@/lib/ai/keys";

export const metadata: Metadata = { title: "AI Models" };
export const dynamic = "force-dynamic";

export default async function AiSettingsPage() {
  const [overrides, active] = await Promise.all([getAiModelOverrides(), activeKeySet()]);
  // Only whether each key exists is sent to the browser — never the keys themselves.
  const sets = keySets().map((s) => ({
    id: s.id,
    label: s.label,
    groq: Boolean(envKeyFor("GROQ", s.id)),
    tavily: Boolean(envKeyFor("TAVILY", s.id)),
  }));

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-semibold">AI Models</h1>
      <KeySetForm sets={sets} active={active} />
      <AiSettingsForm overrides={overrides} />
    </div>
  );
}
