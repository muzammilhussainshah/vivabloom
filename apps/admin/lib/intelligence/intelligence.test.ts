import { describe, expect, it } from "vitest";
import type { ProgramExtraction } from "@monocoupon/validation";
import { analyzeLink, brandMatchers, domainMatchesBrand, isLikelyStoreDomain, mentionsBrand, networkForUrl, parseStoreInput, registrableDomain } from "./domain";
import { focusTermsText, quoteInText, toEvidenceField } from "./evidence";
import { isAllowedByRobots, parseRobots } from "./robots";
import { isPrivateAddress } from "./safeFetch";
import { bottomLine, computeScore, evaluateModelFit } from "./score";
import { buildPolicies, buildProgram } from "./program";
import { commissionRange, popularityScore, priceFit, productFamily, productKey, ratingFromHtml } from "./products";
import { recencyFactor, sourceTier } from "./reputation";
import type { IdentityResult, PolicyItem, ProgramResult, ReputationResult, StoreCheckView } from "./types";
import { isAvoidStore, sortChecks } from "./sort";
import { guessDomain } from "./discover";
import { cleanText } from "./text";
import { trafficTier } from "./traffic";

describe("store input & link analysis", () => {
  it("turns an ad/affiliate link into the store domain and detects the network", () => {
    const input = parseStoreInput(
      "https://www.ekster.com/en-int?utm_source=RAN&ranMID=45176&ranEAID=3360653&tw_source=rakuten&gad_source=1&gclid=Cj0K"
    );
    expect(input.kind).toBe("url");
    if (input.kind !== "url") return;
    expect(input.domain).toBe("ekster.com");
    const signals = analyzeLink(input.url);
    expect(signals.networks.map((n) => n.network)).toEqual(["Rakuten Advertising"]);
    expect(signals.fromGoogleAds).toBe(true);
    expect(signals.cleanUrl).toBe("https://www.ekster.com/en-int");
  });

  it("recognises Social Snowball referral links", () => {
    const input = parseStoreInput("https://www.kittyspout.com/?snowball=QUAN99802&gclid=x");
    if (input.kind !== "url") throw new Error("expected url");
    expect(analyzeLink(input.url).networks[0]?.network).toBe("Social Snowball");
  });

  it("treats text with spaces as a brand name", () => {
    expect(parseStoreInput("Kitty Spout")).toEqual({ kind: "name", name: "Kitty Spout" });
  });

  it("uses the registrable domain", () => {
    expect(registrableDomain("shop.brand.co.uk")).toBe("brand.co.uk");
    expect(registrableDomain("www.tabs.co")).toBe("tabs.co");
  });

  it("never treats marketplaces or networks as a store", () => {
    expect(isLikelyStoreDomain("amazon.com")).toBe(false);
    expect(isLikelyStoreDomain("awin.com")).toBe(false);
    expect(isLikelyStoreDomain("kittyspout.com")).toBe(true);
  });

  it("maps network domains", () => {
    expect(networkForUrl("https://kittyspout.socialsnowball.io/signup/abc")).toBe("Social Snowball");
    expect(networkForUrl("https://af.uppromote.com/x/register")).toBe("UpPromote");
    expect(networkForUrl("https://example.com")).toBeNull();
  });
});

describe("brand matching", () => {
  it("matches compact brand names but not look-alikes", () => {
    const m = brandMatchers("KittySpout", "kittyspout.com");
    expect(mentionsBrand("The Kitty Spout fountain review", m)).toBe(true);
    expect(mentionsBrand("Kitty Up | Affiliate Register", m)).toBe(false);
  });

  it("requires a short domain to stand alone", () => {
    const m = brandMatchers("Tabs", "tabs.co");
    expect(mentionsBrand("Shop at tabs.co/products today", m)).toBe(true);
    expect(mentionsBrand("note2tabs.com affiliate program", m)).toBe(false);
    expect(mentionsBrand("Manage your browser tabs", m)).toBe(true); // short single-word names match as whole words only
  });

  it("does not match everything when the domain is unknown", () => {
    const m = brandMatchers("Zz", "");
    expect(mentionsBrand("completely unrelated text", m)).toBe(false);
  });
});

describe("quote verification", () => {
  const page = "Prohibited:\n- All coupon sites;\n- All search ads (e.g. Google or Bing Search);\nCommission is **20%** of referred sales.";

  it("accepts a verbatim quote despite formatting differences", () => {
    expect(quoteInText("All search ads (e.g. Google or Bing Search)", page)).toBe(true);
    expect(quoteInText("Commission is 20% of referred sales", page)).toBe(true);
  });

  it("accepts ellipsis-joined fragments in order", () => {
    expect(quoteInText("All coupon sites; … All search ads", page)).toBe(true);
  });

  it("rejects paraphrases and too-short quotes", () => {
    expect(quoteInText("Coupon websites are not allowed", page)).toBe(false);
    expect(quoteInText("20%", page)).toBe(false);
  });

  it("marks unmatched values as unverified and empty ones as unknown", () => {
    const sources = [{ url: "https://a.com", text: page }];
    expect(toEvidenceField("20%", "Commission is 20% of referred sales", 0, sources).status).toBe("verified");
    expect(toEvidenceField("25%", "Commission is 25% of sales", 0, sources).status).toBe("unverified");
    expect(toEvidenceField(null, null, null, sources).status).toBe("unknown");
  });

  it("keeps the ad rules of a long terms page inside the budget", () => {
    const filler = Array.from({ length: 300 }, (_, i) => `Affiliates agree to clause ${i} of the affiliate agreement.`).join("\n");
    const text = `${filler}\nThe following are prohibited:\nAll search ads (e.g. Google or Bing Search);\n${filler}`;
    const focused = focusTermsText(text, 2000);
    expect(focused.length).toBeLessThanOrEqual(2100);
    expect(focused).toContain("All search ads (e.g. Google or Bing Search);");
  });
});

describe("robots.txt", () => {
  const rules = parseRobots("User-agent: *\nDisallow: /checkout\nAllow: /checkout/public\nDisallow: /*.json$\n\nUser-agent: VivaBloomAdminBot\nDisallow: /private\nSitemap: https://x.com/sitemap.xml");
  it("uses the most specific group", () => {
    expect(isAllowedByRobots(rules, "VivaBloomAdminBot", "/checkout")).toBe(true);
    expect(isAllowedByRobots(rules, "VivaBloomAdminBot", "/private/a")).toBe(false);
  });
  it("applies longest-match and wildcards for others", () => {
    expect(isAllowedByRobots(rules, "OtherBot", "/checkout/x")).toBe(false);
    expect(isAllowedByRobots(rules, "OtherBot", "/checkout/public/x")).toBe(true);
    expect(isAllowedByRobots(rules, "OtherBot", "/products.json")).toBe(false);
    expect(isAllowedByRobots(rules, "OtherBot", "/products.json?limit=1")).toBe(true);
  });
  it("reads sitemaps", () => {
    expect(rules.sitemaps).toEqual(["https://x.com/sitemap.xml"]);
  });
});

describe("SSRF guard", () => {
  it("blocks private and loopback addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.0.1", "172.20.0.1", "169.254.169.254", "::1", "fd00::1", "::ffff:10.0.0.1"]) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
    expect(isPrivateAddress("104.18.20.1")).toBe(false);
  });
});

const extraction = (over: Partial<ProgramExtraction> = {}): ProgramExtraction => ({
  programFound: "yes",
  programActive: "yes",
  network: null,
  applicationUrl: null,
  commission: null,
  cookieDays: null,
  payoutThreshold: null,
  payoutSchedule: null,
  paymentMethods: null,
  validationPeriod: null,
  approvalRequirements: null,
  policies: [],
  notes: [],
  ...over,
});

describe("policies are evidence-only", () => {
  const sources = [{ url: "https://tabs.co/pages/affiliate-rules", text: "The following are prohibited:\n- All coupon sites;\n- All search ads (e.g. Google or Bing Search);" }];

  it("keeps a status only when its quote is in the source", () => {
    const policies = buildPolicies(
      extraction({
        policies: [
          { key: "coupon_sites", status: "prohibited", quote: "All coupon sites;", source: 0, explanation: "" },
          { key: "paid_search", status: "prohibited", quote: "All search ads (e.g. Google or Bing Search)", source: 0, explanation: "" },
          { key: "direct_linking", status: "allowed", quote: "Direct linking is welcome on all channels", source: 0, explanation: "" },
        ],
      }),
      sources
    );
    const byKey = Object.fromEntries(policies.map((p) => [p.key, p]));
    expect(byKey.paid_search?.status).toBe("prohibited");
    expect(byKey.coupon_sites?.status).toBe("prohibited");
    expect(byKey.direct_linking?.status).toBe("unknown");
    expect(byKey.direct_linking?.unverifiedClaim).toBe("allowed");
    // Implied: no paid search at all ⇒ no brand bidding ⇒ no brand + coupon keywords (same quote).
    expect(byKey.brand_bidding?.status).toBe("prohibited");
    expect(byKey.brand_coupon_keywords?.status).toBe("prohibited");
    expect(byKey.brand_coupon_keywords?.quote).toBe("All search ads (e.g. Google or Bing Search)");
    expect(byKey.trademark_in_ads?.status).toBe("unknown");
    expect(policies).toHaveLength(6);
  });

  it("never implies anything towards 'allowed'", () => {
    const policies = buildPolicies(
      extraction({ policies: [{ key: "paid_search", status: "allowed", quote: "All search ads (e.g. Google or Bing Search)", source: 0, explanation: "" }] }),
      sources
    );
    expect(policies.find((p) => p.key === "brand_bidding")?.status).toBe("unknown");
  });

  it("only trusts a commission rate whose number is in the quote", () => {
    const src = [{ url: "https://s.com/affiliate", text: "Earn 18% commission on every sale you refer." }];
    const ok = buildProgram(
      extraction({ commission: { value: "18%", type: "percentage", rateMin: 18, rateMax: 18, fixedAmount: null, quote: "Earn 18% commission on every sale", source: 0 } }),
      src,
      [],
      []
    );
    expect(ok.commission.status).toBe("verified");
    expect(ok.commission.rateMin).toBe(18);
    const wrong = buildProgram(
      extraction({ commission: { value: "25%", type: "percentage", rateMin: 25, rateMax: 25, fixedAmount: null, quote: "Earn 18% commission on every sale", source: 0 } }),
      src,
      [],
      []
    );
    expect(wrong.commission.status).toBe("unverified");
    expect(wrong.commission.rateMin).toBeNull();
  });
});

const identity = (over: Partial<IdentityResult> = {}): IdentityResult => ({
  name: "Shop",
  title: null,
  description: null,
  logo: null,
  homepageUrl: "https://shop.com/",
  reachable: true,
  fetchedVia: "direct",
  https: true,
  platform: "shopify",
  currency: "USD",
  domainCreatedAt: "2015-01-01T00:00:00Z",
  domainAgeYears: 11,
  registrar: null,
  waybackFirstSeen: "2016-01-01T00:00:00Z",
  onlineYears: 10,
  legalName: null,
  pages: { privacy: "x", terms: "x", refund: "x", shipping: null, contact: "x", about: null, affiliate: [] },
  contact: { emails: ["a@shop.com"], phones: [], address: "1 Main Street" },
  socials: [
    { platform: "Instagram", url: "x" },
    { platform: "Facebook", url: "y" },
  ],
  affiliateLinks: [],
  ...over,
});

const verified = <T,>(value: T) => ({ value, status: "verified" as const, quote: "q", sourceUrl: "u" });
const unknown = { value: null, status: "unknown" as const, quote: null, sourceUrl: null };
const program: ProgramResult = {
  found: "yes",
  active: "yes",
  network: verified("Awin"),
  detectedNetworks: ["Awin"],
  applicationUrl: "https://awin.com/x",
  commission: { ...verified("10%"), type: "percentage", rateMin: 10, rateMax: 10, fixedAmount: null },
  cookieDays: verified(30),
  payoutThreshold: verified("$50"),
  payoutSchedule: verified("monthly"),
  paymentMethods: unknown,
  validationPeriod: verified("45 days"),
  approvalRequirements: unknown,
  notes: [],
  checkedUrls: [],
};
const allowedPolicies: PolicyItem[] = (["paid_search", "brand_bidding", "brand_coupon_keywords", "trademark_in_ads", "coupon_sites", "direct_linking"] as const).map((key) => ({
  key,
  status: "allowed",
  quote: "q",
  sourceUrl: "u",
  explanation: "",
  unverifiedClaim: null,
}));
const cleanRep: ReputationResult = {
  items: [{ kind: "affiliate_positive", summary: "", quote: "q", url: "https://reddit.com/r/a", title: "", date: null, sourceTier: 0.45, weight: 0.3 }],
  customerRating: { value: 4.6, scale: 5, count: 900, platform: "Trustpilot", url: "u", quote: "q" },
  coverage: 12,
  queries: [],
};

describe("scoring", () => {
  it("rates an established, transparent, compatible store as safe", () => {
    const s = computeScore({ identity: identity(), program, policies: allowedPolicies, reputation: cleanRep, products: null });
    expect(s.verdict).toBe("good");
    expect(s.trust).toBeGreaterThanOrEqual(75);
    expect(s.modelFit.status).toBe("ok");
  });

  it("flags a store whose terms ban your ads even if it is otherwise trustworthy", () => {
    const policies = allowedPolicies.map((p) => (p.key === "coupon_sites" ? { ...p, status: "prohibited" as const } : p));
    const s = computeScore({ identity: identity(), program, policies, reputation: cleanRep, products: null });
    expect(s.modelFit.status).toBe("conflict");
    expect(s.verdict).toBe("caution");
    expect(s.negatives[0]).toContain("coupon");
  });

  it("calls a store risky when credible sources report unpaid commissions", () => {
    const rep: ReputationResult = {
      ...cleanRep,
      items: [
        { kind: "affiliate_unpaid", summary: "", quote: "q", url: "https://www.affiliatefix.com/t/1", title: "", date: "2026-09", sourceTier: 0.7, weight: 0.65 },
        { kind: "affiliate_terminated", summary: "", quote: "q", url: "https://www.reddit.com/r/x/1", title: "", date: "2026-08", sourceTier: 0.45, weight: 0.4 },
        { kind: "affiliate_unpaid", summary: "", quote: "q", url: "https://www.trustpilot.com/review/x", title: "", date: "2026-07", sourceTier: 0.6, weight: 0.5 },
      ],
    };
    const s = computeScore({ identity: identity(), program, policies: allowedPolicies, reputation: rep, products: null });
    expect(s.riskLevel).toBe("high");
    expect(s.verdict).toBe("risky");
  });

  it("never reports 'safe' when there is no evidence", () => {
    const s = computeScore({ identity: null, program: null, policies: null, reputation: null, products: null });
    expect(s.verdict).toBe("insufficient");
    expect(s.confidence).toBeLessThan(0.35);
  });

  it("asks for written confirmation when rules are missing", () => {
    expect(evaluateModelFit(allowedPolicies.map((p) => ({ ...p, status: "unknown" as const }))).status).toBe("unknown");
    expect(evaluateModelFit(allowedPolicies.map((p) => (p.key === "brand_bidding" ? { ...p, status: "unknown" as const } : p))).status).toBe("check");
  });
});

describe("products", () => {
  it("estimates commission only from a verified rate", () => {
    expect(commissionRange(100, program)).toEqual({ min: 10, max: 10 });
    expect(commissionRange(100, { ...program, commission: { ...program.commission, status: "unverified" } })).toEqual({ min: null, max: null });
  });

  it("groups variants into one product family without merging a whole brand", () => {
    expect(productFamily("Daily Ultimate Longevity - Quarterly Refills", "IM8 Health")).toBe(productFamily("Daily Ultimate Longevity", "IM8 Health"));
    expect(productFamily("The Beckham Stack Pro - Quarterly Refills (Pro)", "IM8 Health")).toBe(productFamily("The Beckham Stack Pro - Quarterly Refills", "IM8 Health"));
    expect(productFamily("The KittySpout™ - Wireless Fountain 2.0", "KittySpout")).not.toBe(productFamily("The KittySpout™ - Health & Happiness Cat Kit", "KittySpout"));
    expect(productFamily("The KittySpout™ - Wireless Fountain 2.0", "KittySpout")).not.toBe(productFamily("Stainless Steel Replacement Filters", "KittySpout"));
  });

  it("prefers prices that suit paid search", () => {
    expect(priceFit(10)).toBeLessThan(0.2);
    expect(priceFit(120)).toBe(1);
    expect(priceFit(1500)).toBeLessThan(0.5);
  });

  it("reads ratings from JSON-LD and Judge.me markup", () => {
    const ld = `<script type="application/ld+json">{"@type":"Product","name":"X","offers":{"price":"20","priceCurrency":"USD"},"aggregateRating":{"ratingValue":"4.8","reviewCount":"321"}}</script>`;
    expect(ratingFromHtml(ld)).toEqual({ rating: 4.8, reviewCount: 321, currency: "USD" });
    expect(ratingFromHtml(`<div data-average-rating='4.50' data-number-of-reviews='77'></div>`)).toMatchObject({ rating: 4.5, reviewCount: 77 });
  });
});

describe("reputation weighting", () => {
  it("weights sources by credibility and recency", () => {
    expect(sourceTier("https://www.ftc.gov/x", "shop.com")).toBe(1);
    expect(sourceTier("https://shop.com/reviews", "shop.com")).toBe(0.1);
    expect(sourceTier("https://www.reddit.com/r/x", "shop.com")).toBeLessThan(sourceTier("https://www.trustpilot.com/review/x", "shop.com"));
    const now = Date.parse("2026-11-24");
    expect(recencyFactor("2026-11", now)).toBeGreaterThan(recencyFactor("2023-01", now));
    expect(recencyFactor(null, now)).toBe(0.5);
  });
});

describe("popularity", () => {
  const base = { key: "k", id: "1", name: "X", url: "u", image: null, price: 50, compareAtPrice: null, currency: "USD", available: true, productType: null, descriptionLength: 0, imageCount: 0, bestsellerRank: null, featuredRank: null, webMentions: 0, rating: null, reviewCount: null };
  const present = { bestseller: true, featured: true, reviews: true, mentions: true };

  it("ranks the store's #1 best-seller above a product missing from every list", () => {
    const top = popularityScore({ ...base, bestsellerRank: 1, featuredRank: 2, reviewCount: 800, webMentions: 3 }, present) ?? 0;
    const unknownProduct = popularityScore(base, present) ?? 0;
    expect(top).toBeGreaterThan(0.85);
    expect(unknownProduct).toBe(0);
  });

  it("is unknown when the store offers no popularity signals at all", () => {
    expect(popularityScore(base, { bestseller: false, featured: false, reviews: false, mentions: false })).toBeNull();
  });

  it("treats the same product linked differently as one", () => {
    expect(productKey("https://www.ekster.com/en-int/products/grid-backpack?variant=1")).toBe(productKey("https://www.ekster.com/products/grid-backpack"));
    expect(productKey("https://www.myprotein.com/p/sports-nutrition/impact-whey-protein-powder/10530943/#reviews")).toBe(
      productKey("https://www.myprotein.com/p/sports-nutrition/impact-whey-protein-powder/10530943")
    );
  });

  it("reads ProductGroup structured data (variants)", () => {
    const html = `<script type="application/ld+json">{"@type":"ProductGroup","name":"Impact Whey","aggregateRating":{"ratingValue":4.6,"reviewCount":51234},"hasVariant":[{"@type":"Product","offers":{"price":"24.99","priceCurrency":"GBP"}},{"@type":"Product","offers":{"price":"18.49","priceCurrency":"GBP"}}]}</script>`;
    expect(ratingFromHtml(html)).toEqual({ rating: 4.6, reviewCount: 51234, currency: "GBP" });
  });

  it("groups 'Name: subtitle' variants", () => {
    expect(productFamily("Daily Ultimate Longevity: Healthy Aging", "IM8 Health")).toBe(productFamily("Daily Ultimate Longevity - Quarterly Refills", "IM8 Health"));
  });
});

describe("bottom line", () => {
  it("says don't advertise when the terms ban your ads, even for a trustworthy store", () => {
    const s = computeScore({ identity: identity(), program, policies: allowedPolicies.map((p) => (p.key === "coupon_sites" ? { ...p, status: "prohibited" as const } : p)), reputation: cleanRep, products: null });
    expect(bottomLine(s, program).title).toMatch(/Don't run your coupon ads/);
  });

  it("asks for written approval when a trustworthy store's ad rules are unknown", () => {
    const s = computeScore({ identity: identity(), program, policies: allowedPolicies.map((p) => ({ ...p, status: "unknown" as const })), reputation: cleanRep, products: null });
    expect(s.bottomLine?.tone).toBe("warn");
    expect(s.bottomLine?.title).toMatch(/confirm the ad rules/);
  });

  it("gives the go-ahead only when the store is trustworthy and the rules allow your ads", () => {
    const s = computeScore({ identity: identity(), program, policies: allowedPolicies, reputation: cleanRep, products: null });
    expect(s.bottomLine?.tone).toBe("good");
  });
});

describe("checked stores ordering", () => {
  const mk = (id: string, tone: "good" | "warn" | "bad" | "muted", verdict: "good" | "caution" | "risky" | "insufficient", trust: number) =>
    ({ id, lastCheckedAt: `2026-11-2${id.length}T00:00:00Z`, score: { trust, risk: 10, verdict, bottomLine: { tone, title: "", detail: "" } } }) as unknown as StoreCheckView;

  it("puts promotable stores first and stores to avoid last", () => {
    const list = [mk("ban", "bad", "caution", 69), mk("ok", "good", "good", 80), mk("confirm", "warn", "good", 74), mk("care", "warn", "caution", 60)];
    expect(sortChecks(list, "best").map((c) => c.id)).toEqual(["ok", "confirm", "care", "ban"]);
    expect(sortChecks(list, "trust").map((c) => c.id)).toEqual(["ok", "confirm", "ban", "care"]);
  });
});

describe("finding a brand's own website", () => {
  it("only accepts a domain whose name matches the brand", () => {
    expect(domainMatchesBrand("vitaminshoppe.com", "The Vitamin Shoppe")).toBe(true);
    expect(domainMatchesBrand("tavily.com", "The Vitamin Shoppe")).toBe(false);
    expect(domainMatchesBrand("legionathletics.com", "Legion Athletics")).toBe(true);
    expect(domainMatchesBrand("revshare.so", "Legion Athletics")).toBe(false);
  });

  it("guesses a .com from the brand name (confirmed later by the site itself)", () => {
    expect(guessDomain("Legion Athletics")).toBe("legionathletics.com");
    expect(guessDomain("The Vitamin Shoppe")).toBe("vitaminshoppe.com");
    expect(isLikelyStoreDomain("tavily.com")).toBe(false);
  });
});

describe("risky stores tab", () => {
  it("puts stores whose bottom line says don't advertise into the avoid tab", () => {
    const view = (tone: "good" | "warn" | "bad" | "muted" | null) => ({ score: tone ? { bottomLine: { tone } } : null }) as unknown as StoreCheckView;
    expect(isAvoidStore(view("bad"))).toBe(true);
    expect(isAvoidStore(view("warn"))).toBe(false);
    expect(isAvoidStore(view(null))).toBe(false);
  });
});

describe("display text", () => {
  it("removes markdown left in AI quotes", () => {
    expect(cleanText("You’ll earn **10% commission**on every sale")).toBe("You’ll earn 10% commission on every sale");
    expect(cleanText("[Become an Affiliate](https://x.com/a(b)c)")).toBe("Become an Affiliate");
  });
});

describe("traffic tiers", () => {
  it("maps a rank to a popularity tier", () => {
    expect(trafficTier(5_000)).toBe("very_high");
    expect(trafficTier(205_481)).toBe("medium");
    expect(trafficTier(900_000)).toBe("low");
    expect(trafficTier(null)).toBe("unranked");
  });
});

describe("categoryOf", () => {
  it("prefers the saved category, else guesses from the store's text, else null", async () => {
    const { categoryOf } = await import("./category");
    const base = { name: "X", domain: "x.com", identity: null, products: null };
    expect(categoryOf({ ...base, category: "Fashion" })).toBe("Fashion");
    expect(categoryOf({ ...base, category: null, name: "Whey Protein Co", domain: "wheyprotein.com" })).toBe("Supplements");
    expect(categoryOf({ ...base, category: null })).toBeNull();
  });
});

describe("network detection", () => {
  it("finds every network named in text and only those next to the brand on third-party pages", async () => {
    const { findNetworks, networksNearBrand, brandMatchers } = await import("./domain");
    expect(findNetworks("Join via Social Snowball or apply on https://app.impact.com/x and ShareASale").sort()).toEqual(["Impact", "ShareASale (now Awin)", "Social Snowball"]);
    expect(findNetworks("We have an impact on the world")).toEqual([]);
    const m = brandMatchers("Emmafy", "emmafy.com");
    const filler = "x ".repeat(2000);
    expect(networksNearBrand(`Emmafy affiliate program runs on Social Snowball. ${filler} Other brand is on Awin.`, m)).toEqual(["Social Snowball"]);
  });
});

describe("provider rate-limit parsing", () => {
  it("reads limit, used and wait time from Groq's 429 message", async () => {
    const { parseRateLimit } = await import("../ai/usage");
    const msg = "429 Rate limit reached for model `openai/gpt-oss-120b` in organization `org_x` service tier `on_demand` on tokens per day (TPD): Limit 200000, Used 198684, Requested 5703. Please try again in 31m35.184s. Need more tokens?";
    expect(parseRateLimit(msg)).toEqual({ kind: "day", limit: 200000, used: 198684, waitMs: (31 * 60 + 35.184) * 1000 });
    expect(parseRateLimit("on tokens per minute (TPM): Limit 8000, Used 7900. Please try again in 12.5s.")).toMatchObject({ kind: "minute", limit: 8000, waitMs: 12500 });
  });
});

describe("early lead signals", () => {
  it("flags a ban on coupon sites / paid search on an affiliate page, and only mentions otherwise", async () => {
    const { scanAdRules, parseCommission, leadScore } = await import("./leads");
    const ban = scanAdRules("Welcome to our program. Coupon and deal sites are not permitted to join. We pay monthly.", "https://x.com/aff");
    expect(ban?.level).toBe("ban");
    expect(ban?.text).toContain("not permitted");
    expect(scanAdRules("Our coupon policy is described in the program terms document below.", "https://x.com/aff")?.level).toBe("mention");
    expect(scanAdRules("We work with all types of partners including Review Sites, Coupon Sites and Influencers.", "https://x.com/aff")?.level).toBe("friendly");
    expect(scanAdRules("Commissions will not be paid on orders using unauthorized coupon codes or promo codes from coupon sites.", "https://x.com/aff")?.level).toBe("mention");
    expect(scanAdRules("Content must not infringe on copyright, trademark, or any personal or property rights of others.", "u")).toBeNull();
    expect(scanAdRules("Share your unique promo code with your followers to encourage them to purchase our products.", "u")).toBeNull();
    expect(scanAdRules("As a partner, you won’t be allowed to: use paid advertising to promote your program, including Google Ads.", "u")?.level).toBe("ban");
    expect(scanAdRules("Earn 10% on every sale with our creator program and fast payouts.", "https://x.com/aff")).toBeNull();
    expect(parseCommission("5–12% commission, 30-day cookie")).toEqual({ min: 5, max: 12 });
    expect(parseCommission("up to 8% per sale")).toEqual({ min: 8, max: 8 });
    expect(parseCommission("flat $20 per sale")).toBeNull();
    const good = leadScore({ hasSiteEvidence: true, commissionMax: 12, network: "Impact", tier: "high", warning: null, checkVerdict: null, lostMoneyBefore: false });
    const bad = leadScore({ hasSiteEvidence: true, commissionMax: 12, network: "Impact", tier: "high", warning: ban, checkVerdict: null, lostMoneyBefore: false });
    expect(good.band).toBe("strong");
    expect(bad.band).toBe("avoid");
    expect(bad.score).toBeLessThan(good.score);
  });
});

describe("city demand keywords", () => {
  it("turns product names into short searchable keywords with the brand, plus brand + coupon rows", async () => {
    const { productKeyword, buildCityKeywords } = await import("./cityDemand");
    expect(productKeyword("Impact Whey Protein Powder - Chocolate, 1kg", "Myprotein")).toBe("myprotein impact whey protein powder");
    expect(productKeyword("Grass-Fed Whey Protein Isolate (2.2 lbs)", "Transparent Labs")).toBe("transparent labs grass fed whey protein isolate");
    expect(productKeyword("Myprotein Clear Whey | 20 servings", "Myprotein")).toBe("myprotein clear whey");
    const rows = buildCityKeywords("Myprotein", []);
    expect(rows.map((r) => r.keyword)).toEqual(["myprotein", "myprotein coupon", "myprotein promo code", "myprotein discount code"]);
  });

  it("explains Google Ads API errors in plain words", async () => {
    const { explainAdsError } = await import("./googleAds");
    expect(explainAdsError(403, { error: { message: "The developer token is only approved for use with test accounts." } })).toMatch(/Basic access/);
    expect(explainAdsError(429, {})).toMatch(/daily limit/);
  });
});

import { trafficInsights } from "./trafficInsights";

describe("trafficInsights", () => {
  const mk = (ranks: number[]) => ({
    source: "tranco" as const,
    checkedAt: "2026-11-24T00:00:00Z",
    listed: true,
    rank: ranks[ranks.length - 1]!,
    history: ranks.map((rank, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, rank })),
    changePct: Math.round(((ranks[0]! - ranks[ranks.length - 1]!) / ranks[0]!) * 1000) / 10,
    best: Math.min(...ranks),
    worst: Math.max(...ranks),
    tier: "medium" as const,
  });

  it("reads a steady fall as falling fast with a streak", () => {
    const ranks = Array.from({ length: 30 }, (_, i) => 115_000 + i * 860);
    const ins = trafficInsights(mk(ranks))!;
    expect(ins.verdict.headline).toBe("Falling fast");
    expect(ins.streak).toEqual({ direction: "down", days: 29 });
    expect(ins.change7Pct).toBeLessThan(0);
    expect(ins.bestDay.rank).toBe(115_000);
    expect(ins.beatsPct).toBeGreaterThan(85);
  });

  it("reads a flat line as steady and stable", () => {
    const ins = trafficInsights(mk([50_000, 50_200, 49_900, 50_100, 50_000, 50_050, 49_950, 50_000]))!;
    expect(ins.verdict.headline).toBe("Steady");
    expect(ins.stability.label).toBe("Stable");
  });

  it("returns null when the site isn't ranked", () => {
    expect(trafficInsights({ ...mk([1, 2]), listed: false, rank: null })).toBeNull();
  });
});

import { displayDomainFromScript, parseCreative } from "./adsTransparency";
import { flag, runLength } from "./adDates";

describe("ads transparency parsing", () => {
  it("reads a creative from the search response", () => {
    const c = parseCreative({
      "1": "AR01886734568552136705",
      "2": "CR15587658467307945985",
      "3": { "3": { "2": '<img src="https://tpc.googlesyndication.com/archive/simgad/123" height="181" width="400">' } },
      "4": 1,
      "6": { "1": "1781551765" },
      "7": { "1": "1795998763" },
      "12": "PATRONUM WEB PRIVATE LIMITED",
      "13": 7,
      "14": "transparentlabs.com",
    })!;
    expect(c.advertiserName).toBe("PATRONUM WEB PRIVATE LIMITED");
    expect(c.imageUrl).toBe("https://tpc.googlesyndication.com/archive/simgad/123");
    expect(c.firstShown).toBe("2026-06-15");
    expect(c.domain).toBe("transparentlabs.com");
    expect(c.advertiserAdCount).toBe(7);
    expect(parseCreative({ "1": 5 })).toBeNull();
  });

  it("finds the display domain in a text ad script, skipping business names", () => {
    const script = "x\u003cdiv\u003e\u2066Her Fantasy Box\u2069\u003c/div\u003e css{a:b} \u2066www.GamsGo.com\u2069\\\\";
    expect(displayDomainFromScript(script)).toBe("gamsgo.com");
    expect(displayDomainFromScript("nothing here")).toBeNull();
  });

  it("formats run lengths and flags", () => {
    expect(runLength("2026-11-01", "2026-11-12")).toBe("12 days");
    expect(runLength("2026-01-01", "2026-07-01")).toBe("6 months");
    expect(runLength("2022-08-13", "2026-11-30")).toBe("4 yrs 4 mo");
    expect(runLength(null, "2026-01-01")).toBe("—");
    expect(flag("in")).toBe("🇮🇳");
    expect(flag(null)).toBe("");
  });
});

import { advertiserRole, type StoreAdvertiser } from "./adsTransparency";

describe("advertiserRole", () => {
  const adv = (id: string, ads: number, first: string, last: string, likelyStore = false): StoreAdvertiser => ({
    id, name: id, country: null, adsForStore: ads, firstShown: first, lastShown: last, active: true, likelyStore, samples: [], totalAdsLabel: null,
  });
  it("treats the dominant long-running account as probably the store", () => {
    const all = [adv("big", 115, "2022-08-13", "2026-11-30"), adv("a", 30, "2026-05-05", "2026-07-01"), adv("b", 4, "2026-11-27", "2026-11-30")];
    expect(advertiserRole(all[0]!, all)).toBe("probably_store");
    expect(advertiserRole(all[1]!, all)).toBe("affiliate");
  });
  it("prefers a brand-name match and never guesses alongside it", () => {
    const all = [adv("big", 115, "2022-08-13", "2026-11-30"), adv("brand", 3, "2026-01-01", "2026-11-30", true)];
    expect(advertiserRole(all[1]!, all)).toBe("store");
    expect(advertiserRole(all[0]!, all)).toBe("affiliate");
  });
});

import { brandFromAdText, readTextAd } from "./adsTransparency";

describe("brandFromAdText", () => {
  it("pulls the store out of coupon headlines", () => {
    expect(brandFromAdText(["35% Off Polymaker Discounts - Extra 30% Off Discount Code"])).toBe("Polymaker");
    expect(brandFromAdText(["80% Off Rebellious Fashion Promos - Extra 30% Off Discount Code"])).toBe("Rebellious Fashion");
    expect(brandFromAdText(["Up To 50% Off Larineco Promos"])).toBe("Larineco");
    expect(brandFromAdText(["Nike Promo Code 2026"])).toBe("Nike");
    expect(brandFromAdText(["Coupon code polymaker"])).toBe("Polymaker");
    expect(brandFromAdText(["Claim Your Polymaker Code"])).toBe("Polymaker");
  });
  it("ignores generic deal wording", () => {
    expect(brandFromAdText(["2026 Mega Deals", "Shop Huge Discounts & Codes on Your Favourite Brands"])).toBeNull();
    expect(brandFromAdText(["Transparent Labs supplements for clean performance."])).toBeNull();
  });
  it("reads domain and headline lines from an ad script", () => {
    const r = readTextAd("<div>35% Off Polymaker Discounts</div><span>\u2066www.storerelief.com/\u2069</span><b>\u2066Claim Your Polymaker Code\u2069</b>");
    expect(r.domain).toBe("storerelief.com");
    expect(r.texts[0]).toBe("35% Off Polymaker Discounts");
    expect(r.texts).toContain("Claim Your Polymaker Code");
  });
});

describe("brandFromAdText edge cases", () => {
  it("handles dollar-off and Today prefixes, and skips generic lines", () => {
    expect(brandFromAdText(["Today $20 Off CampSnap Coupons"])).toBe("CampSnap");
    expect(brandFromAdText(["Today 50% Off Sihoo Coupons"])).toBe("Sihoo");
    expect(brandFromAdText(["Find Verified Codes Today"])).toBeNull();
  });
  it("does not treat display paths as ad text", () => {
    expect(readTextAd("<div>www.freshtrendfinds.com/coupon/promo_codes</div><div>40% Off Snapmaker Coupons</div>").texts).toEqual(["40% Off Snapmaker Coupons"]);
  });
});

import { imageRead, storeForRead, summarizeReads } from "./adsTransparency";

describe("picture ad reads", () => {
  it("prefers the headline parser, falls back to a sane AI answer", () => {
    expect(storeForRead("45% Off Dad Gang Promos - Extra 15% Off Coupon Code", "Something Else")).toBe("Dad Gang");
    expect(storeForRead("Official Website - Your Daily Health Drink", "AG1")).toBe("AG1");
    expect(storeForRead("Shop Today", "Mega Deals")).toBeNull();
    expect(storeForRead("Shop Today", "storerelief.com")).toBeNull();
    expect(storeForRead(null, null)).toBeNull();
  });
  it("turns an AI read into an AdRead with the display domain", () => {
    const r = imageRead({ firstShown: "2026-06-01", lastShown: "2026-11-30" }, { headline: "55% Off Viori Promos", displayUrl: "www.storerelief.com/coupon/promo_codes", store: "Viori" });
    expect(r).toMatchObject({ source: "image", store: "Viori", domain: "storerelief.com" });
  });
  it("merges stores and websites across reads", () => {
    const s = summarizeReads({
      a: { source: "text", headline: "x", store: "CampSnap", domain: "a.com", firstShown: "2026-01-01", lastShown: "2026-02-01" },
      b: { source: "image", headline: "y", store: "Camp Snap", domain: "a.com", firstShown: "2025-12-01", lastShown: "2026-03-01" },
      c: { source: "image", headline: null, store: null, domain: null, firstShown: "2026-01-01", lastShown: "2026-01-02" },
    });
    expect(s.brands).toHaveLength(1);
    expect(s.brands![0]).toMatchObject({ ads: 2, firstShown: "2025-12-01", lastShown: "2026-03-01" });
    expect(s.domains).toEqual([{ domain: "a.com", ads: 2, firstShown: "2025-12-01", lastShown: "2026-03-01" }]);
  });
});

describe("brand casing", () => {
  it("keeps brand styling and title-cases only lowercase matches", () => {
    expect(brandFromAdText(["Today 55% Off iCarsoft Coupons"])).toBe("iCarsoft");
    expect(brandFromAdText(["Coupon code polymaker"])).toBe("Polymaker");
  });
});

import { envKeyFor, groqUsageBucket, keySets } from "@/lib/ai/keys";

describe("AI key sets", () => {
  it("uses the set's own key, else the plain fallback", () => {
    const saved = { ...process.env };
    process.env.GROQ_API_KEY = "plain";
    process.env.GROQ_API_KEY_MUZAMMIL = "muz";
    delete process.env.GROQ_API_KEY_ABDULLAH;
    expect(envKeyFor("GROQ", "muzammil")).toBe("muz");
    expect(envKeyFor("GROQ", "abdullah")).toBe("plain");
    process.env = saved;
  });
  it("lists the sets declared in the environment with their email labels", () => {
    const saved = { ...process.env };
    for (const k of Object.keys(process.env)) if (k.startsWith("AI_KEYSET_")) delete process.env[k];
    expect(keySets()).toEqual([{ id: "default", label: "Default keys" }]);
    process.env.AI_KEYSET_ABDULLAH1_LABEL = "a1@example.com";
    process.env.AI_KEYSET_MUZAMMIL_LABEL = "m@example.com";
    expect(keySets()).toEqual([
      { id: "abdullah1", label: "a1@example.com" },
      { id: "muzammil", label: "m@example.com" },
    ]);
    process.env = saved;
  });
  it("keeps usage per account", () => {
    expect(groqUsageBucket("default")).toBe("groq");
    expect(groqUsageBucket("muzammil")).toBe("groq:muzammil");
  });
});

import { consonantSkeleton, spellingVariants } from "./adsTransparency";

describe("spelling variants for advertiser names", () => {
  it("matches spellings of the same sound", () => {
    expect(consonantSkeleton("Zareek")).toBe(consonantSkeleton("Zeerak"));
    expect(consonantSkeleton("Danish")).toBe(consonantSkeleton("Daanish"));
    expect(consonantSkeleton("Faizan")).not.toBe(consonantSkeleton("Farhan"));
  });
  it("generates the common vowel variants", () => {
    const v = spellingVariants("zareek");
    expect(v).toContain("zeerak");
    expect(v).toContain("zarak");
    expect(v).not.toContain("zareek");
    expect(v.length).toBeLessThanOrEqual(30);
  });
});

describe("spelling variant order", () => {
  it("tries the swapped vowels first", () => {
    expect(spellingVariants("zareek")[0]).toBe("zeerak");
  });
});

import { decide, diffProfiles } from "./competitors";
import { snapshotChanges } from "./advertiserStore";

describe("competitor watch", () => {
  const prof = (checkedAt: string, brands: { brand: string; lastShown: string }[]) =>
    ({ advertiserId: "AR1", name: "X", checkedAt, brands: brands.map((b) => ({ ...b, ads: 1, firstShown: "2026-01-01", headline: "", domain: null })) }) as never;

  it("finds stores started and stopped between two reads", () => {
    const prev = prof("2026-11-01T00:00:00Z", [{ brand: "Halo Collar", lastShown: "2026-10-31" }, { brand: "Aosom", lastShown: "2026-10-31" }]);
    const next = prof("2026-11-20T00:00:00Z", [{ brand: "Halo Collar", lastShown: "2026-11-05" }, { brand: "Aosom", lastShown: "2026-11-19" }, { brand: "Momcozy", lastShown: "2026-11-19" }]);
    const d = diffProfiles(prev, next);
    expect(d.started.map((b) => b.brand)).toEqual(["Momcozy"]);
    expect(d.stopped.map((b) => b.brand)).toEqual(["Halo Collar"]);
  });

  it("makes the Go / Check / Wait / Avoid call", () => {
    const base = { advertisers: [], banSignal: false, liveCount: 2, longestRunDays: 200, check: { id: "1", tone: "good", verdict: "good", bottomLine: null, domain: "x.com", logo: null } };
    expect(decide(base).decision).toBe("go");
    expect(decide({ ...base, check: null }).decision).toBe("check");
    expect(decide({ ...base, liveCount: 0 }).decision).toBe("wait");
    expect(decide({ ...base, banSignal: true }).decision).toBe("avoid");
    expect(decide({ ...base, check: { ...base.check, tone: "bad" } }).decision).toBe("avoid");
  });

  it("shows what changed between history snapshots", () => {
    const snap = (keys: string[]) => ({ takenAt: "", totalAdsLabel: null, adsLoaded: 0, brandCount: 0, liveBrandCount: 0, domainCount: 0, brands: keys.map((k) => ({ brand: k, key: k.toLowerCase(), firstShown: "", lastShown: "", ads: 1, live: true })) });
    expect(snapshotChanges(snap(["A", "C"]), snap(["A", "B"]))).toEqual({ added: ["C"], removed: ["B"] });
    expect(snapshotChanges(snap(["A"]), undefined)).toEqual({ added: [], removed: [] });
  });
});
