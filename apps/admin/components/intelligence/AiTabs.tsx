import Link from "next/link";
import type { ReactNode } from "react";

export type AiTabKey = "find" | "opportunities" | "competitors" | "checked" | "shortlist" | "avoid" | "archived";

interface Tab {
  key: AiTabKey;
  label: string;
  href: string;
  count?: number | null;
  icon: ReactNode;
  tone?: "default" | "danger" | "star" | "alert";
}

const I = {
  radar: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="h-4 w-4" aria-hidden="true">
      <circle cx="10" cy="10" r="7.5" />
      <circle cx="10" cy="10" r="4" />
      <path d="M10 10l5-5" />
    </svg>
  ),
  trend: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
      <path d="M3 14l4.5-4.5 3 3L17 6" />
      <path d="M12.5 6H17v4.5" />
    </svg>
  ),
  eye: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
      <path d="M1.8 10S4.8 4.5 10 4.5 18.2 10 18.2 10 15.2 15.5 10 15.5 1.8 10 1.8 10z" />
      <circle cx="10" cy="10" r="2.5" />
    </svg>
  ),
  check: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
      <path d="M10 18a8 8 0 100-16 8 8 0 000 16z" />
      <path d="M6.5 10.2l2.3 2.3 4.7-4.9" />
    </svg>
  ),
  star: (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true">
      <path d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.6L10 14.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8L10 1.8z" />
    </svg>
  ),
  alert: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
      <path d="M10 2.5l8 14H2l8-14z" />
      <path d="M10 8v3.5M10 14.2v.1" />
    </svg>
  ),
  box: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
      <path d="M3 6h14v11H3zM2 3h16v3H2zM8 10h4" />
    </svg>
  ),
};

/** Store Checker navigation: "AI discovery" tools and "Your stores" lists, as two pill groups. */
export function AiTabs({ active, counts }: { active: AiTabKey; counts: { shortlist: number; promote: number; avoid: number; archived: number; alerts: number } }) {
  const discovery: Tab[] = [
    { key: "find", label: "Find new stores", href: "/intelligence?tab=find", icon: I.radar },
    { key: "opportunities", label: "Opportunities", href: "/intelligence/opportunities", icon: I.trend },
    { key: "competitors", label: "Competitors", href: "/intelligence/competitors", count: counts.alerts || null, icon: I.eye, tone: "alert" },
  ];
  const yours: Tab[] = [
    { key: "checked", label: "To promote", href: "/intelligence", count: counts.promote, icon: I.check },
    { key: "shortlist", label: "Shortlist", href: "/intelligence?tab=shortlist", count: counts.shortlist, icon: I.star, tone: "star" },
    { key: "avoid", label: "Risky / avoid", href: "/intelligence?tab=avoid", count: counts.avoid, icon: I.alert, tone: "danger" },
    { key: "archived", label: "Archived", href: "/intelligence?tab=archived", count: counts.archived, icon: I.box },
  ];

  return (
    <nav aria-label="Store Checker sections" className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
      <Group title="AI discovery" tabs={discovery} active={active} accent />
      <Group title="Your stores" tabs={yours} active={active} />
    </nav>
  );
}

function Group({ title, tabs, active, accent = false }: { title: string; tabs: Tab[]; active: AiTabKey; accent?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className={`flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-[0.12em] ${accent ? "text-brand-primary" : "text-text-muted"}`}>
        {accent ? <span className="ai-pulse h-1.5 w-1.5 rounded-full bg-brand-primary" aria-hidden="true" /> : null}
        {title}
      </span>
      <div className="flex min-w-0 flex-wrap gap-1 rounded-2xl border border-border bg-white p-1 shadow-[0_1px_2px_rgba(16,24,20,0.04)]">
        {tabs.map((t) => {
          const on = t.key === active;
          const iconColor = on ? "" : t.tone === "danger" ? "text-red-500" : t.tone === "star" ? "text-amber-500" : accent ? "text-brand-primary" : "text-text-muted";
          return (
            <Link
              key={t.key}
              href={t.href}
              aria-current={on ? "page" : undefined}
              className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
                on ? (t.tone === "danger" ? "bg-red-600 text-white shadow-sm" : "bg-brand-primary text-white shadow-sm") : "text-text-muted hover:bg-surface hover:text-text"
              }`}
            >
              <span className={iconColor}>{t.icon}</span>
              {t.label}
              {t.count != null && t.count > 0 ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                    on ? "bg-white/20 text-white" : t.tone === "danger" ? "bg-red-50 text-red-700" : t.tone === "alert" ? "bg-brand-primary text-white" : "bg-surface text-text-muted"
                  }`}
                >
                  {t.count}
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
