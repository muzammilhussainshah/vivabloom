import Link from "next/link";

export type AiTabKey = "find" | "opportunities" | "competitors" | "checked" | "shortlist" | "avoid" | "archived";

interface Tab {
  key: AiTabKey;
  label: string;
  href: string;
  count?: number | null;
  danger?: boolean;
  notify?: boolean;
}

/** Store Checker navigation: one clean underline tab bar — your stores first, then the discovery tools. */
export function AiTabs({ active, counts }: { active: AiTabKey | null; counts: { shortlist: number; promote: number; avoid: number; archived: number; alerts: number } }) {
  const yours: Tab[] = [
    { key: "checked", label: "To promote", href: "/intelligence", count: counts.promote },
    { key: "shortlist", label: "Shortlist", href: "/intelligence?tab=shortlist", count: counts.shortlist },
    { key: "avoid", label: "Risky", href: "/intelligence?tab=avoid", count: counts.avoid, danger: true },
    { key: "archived", label: "Archived", href: "/intelligence?tab=archived", count: counts.archived },
  ];
  const discover: Tab[] = [
    { key: "find", label: "Find new stores", href: "/intelligence?tab=find" },
    { key: "opportunities", label: "Opportunities", href: "/intelligence/opportunities" },
    { key: "competitors", label: "Competitors", href: "/intelligence/competitors", count: counts.alerts || null, notify: true },
  ];
  return (
    <nav aria-label="Store Checker sections" className="flex items-end gap-1 overflow-x-auto overflow-y-hidden border-b border-border [scrollbar-width:none]">
      {yours.map((t) => (
        <TabLink key={t.key} t={t} on={t.key === active} />
      ))}
      <span className="mx-2 mb-2.5 h-5 w-px shrink-0 bg-border" aria-hidden="true" />
      {discover.map((t) => (
        <TabLink key={t.key} t={t} on={t.key === active} />
      ))}
    </nav>
  );
}

function TabLink({ t, on }: { t: Tab; on: boolean }) {
  return (
    <Link
      href={t.href}
      aria-current={on ? "page" : undefined}
      className={`relative -mb-px inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-3.5 py-3 text-sm font-medium transition-colors duration-200 ${
        on ? (t.danger ? "text-red-700" : "text-brand-primary") : "text-text-muted hover:text-text"
      }`}
    >
      {t.label}
      {/* underline grows in from the centre on the active tab */}
      <span
        aria-hidden="true"
        className={`absolute inset-x-2 bottom-0 h-0.5 rounded-full transition-all duration-300 ${on ? `ai-grow ${t.danger ? "bg-red-600" : "bg-brand-primary"}` : "scale-x-0 bg-transparent"}`}
      />
      {t.count != null && t.count > 0 ? (
        <span
          className={`rounded-md px-1.5 py-px text-[11px] font-semibold tabular-nums ${
            t.notify ? "bg-brand-primary text-white" : t.danger ? "bg-red-50 text-red-700" : on ? "bg-brand-primary/10 text-brand-primary" : "bg-surface text-text-muted ring-1 ring-inset ring-border"
          }`}
        >
          {t.count}
        </span>
      ) : null}
    </Link>
  );
}
