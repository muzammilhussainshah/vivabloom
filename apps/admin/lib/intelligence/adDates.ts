/** Small date helpers for ad run times ("2022-08-13" style dates). */

export function shortDay(d: string | null | undefined): string {
  if (!d) return "—";
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** "3 yrs 4 mo", "5 months", "12 days" between two days (inclusive-ish). */
export function runLength(first: string | null | undefined, last: string | null | undefined): string {
  if (!first || !last) return "—";
  const days = Math.max(1, Math.round((Date.parse(last) - Date.parse(first)) / 86_400_000) + 1);
  if (days < 45) return `${days} day${days === 1 ? "" : "s"}`;
  const months = Math.round(days / 30.44);
  if (months < 24) return `${months} months`;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return m ? `${y} yrs ${m} mo` : `${y} years`;
}

/** Regional-indicator flag for an ISO-2 country code. */
export function flag(code: string | null | undefined): string {
  if (!code || !/^[a-z]{2}$/i.test(code)) return "";
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

const COUNTRY = new Intl.DisplayNames(["en"], { type: "region" });
export function countryName(code: string | null | undefined): string {
  if (!code) return "Unknown country";
  try {
    return COUNTRY.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}
