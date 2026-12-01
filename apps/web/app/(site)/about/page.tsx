import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { getCachedSiteSettings } from "@/lib/data";
import { resolveSiteName, DEFAULT_CONTACT_EMAIL } from "@/lib/brand";

export const metadata: Metadata = { title: "About Us", alternates: { canonical: "/about" } };

const WHAT_WE_DO = [
  {
    title: "Practical Shopping Guides",
    description:
      "Our main work is the blog: plain-English guides on reading labels, comparing cost per serving, and spending less on everyday wellness and lifestyle products.",
  },
  {
    title: "A Small, Hand-Picked Store List",
    description:
      "Alongside the guides we list offers for a small number of stores we've looked at ourselves. We keep the list short on purpose and only add a store when we can check its offer.",
  },
  {
    title: "Honest Offer Details",
    description:
      "Where we show a discount, it's the one we found on the store's own site. The final price and terms are always the ones shown at the store's checkout.",
  },
];

const VALUES = [
  {
    title: "Trust & Transparency",
    description: "We disclose when a link may earn us a commission at no cost to you, and we only show a \"checked\" date when we actually checked.",
  },
  {
    title: "User-First Approach",
    description: "No account walls, no fake countdown timers, no invented view counts or ratings.",
  },
  {
    title: "Quality Over Quantity",
    description: "We'd rather list a few stores we know than pad the site with hundreds we've never looked at.",
  },
  {
    title: "Continuous Improvement",
    description: "We update or remove offers when they change or end, and keep adding original guides.",
  },
];

const WHY_CHOOSE_US = [
  "Independent, practical guides you can read for free.",
  "A short store list we can actually stand behind, instead of thousands of unchecked codes.",
  "A simple, fast site with no sign-up required.",
  "Clear affiliate disclosure on every page that earns a commission.",
];

export default async function AboutPage() {
  const siteName = resolveSiteName((await getCachedSiteSettings()).siteName);
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-12 px-5 py-10 sm:px-8 sm:py-14">
      <PageHeader
        eyebrow="About us"
        title={`About ${siteName}`}
        description={
          <>
            {siteName} is a shopping-guide blog. We publish practical articles that help people compare
            products and spend less, and we list offers for a small number of stores we have looked at
            ourselves.
          </>
        }
      />

      <section className="flex flex-col gap-4">
        <h2 className="font-serif text-2xl font-bold tracking-tight">Our Mission</h2>
        <p className="text-text-muted">
          To help people shop smarter with clear, honest guides, and to be upfront about how the site
          is funded.
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-serif text-2xl font-bold tracking-tight">What We Do</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {WHAT_WE_DO.map((item) => (
            <div key={item.title} className="flex flex-col gap-2 rounded-2xl border border-border bg-surface-muted p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
              <p className="font-semibold text-text">{item.title}</p>
              <p className="text-sm leading-relaxed text-text-muted">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-serif text-2xl font-bold tracking-tight">Our Values</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {VALUES.map((item) => (
            <div key={item.title} className="flex flex-col gap-2 rounded-2xl border border-border bg-surface-muted p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
              <p className="font-semibold text-text">{item.title}</p>
              <p className="text-sm leading-relaxed text-text-muted">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-serif text-2xl font-bold tracking-tight">Why Choose Us</h2>
        <ol className="flex flex-col gap-3">
          {WHY_CHOOSE_US.map((item, i) => (
            <li key={i} className="flex items-center gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-primary text-xs font-semibold text-white">
                {i + 1}
              </span>
              <span className="text-sm text-text-muted">{item}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-serif text-2xl font-bold tracking-tight">Who Operates {siteName}</h2>
        <p className="text-text-muted">
          {siteName} is built and run by <strong>AppMash Limited</strong>, a UK-based software solutions
          company. AppMash Limited designs and builds software products for clients as well as its own
          in-house web platforms. {siteName} is one of those: a shopping-guide blog that may earn a
          commission when readers buy through some of its links.
        </p>
        <div className="rounded-2xl border border-border bg-surface-muted p-5 text-sm text-text-muted shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
          <p className="font-medium text-text">AppMash Limited</p>
          <p className="mt-1">Office 875, 55 Gracechurch Street, London, United Kingdom, EC3V 0HR</p>
          <p className="mt-1">
            Email:{" "}
            <a href={`mailto:${DEFAULT_CONTACT_EMAIL}`} className="text-brand-primary hover:underline">
              {DEFAULT_CONTACT_EMAIL}
            </a>
          </p>
        </div>
      </section>
    </div>
  );
}
