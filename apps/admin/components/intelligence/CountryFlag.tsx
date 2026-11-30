import { countryName } from "@/lib/intelligence/adDates";

/** Small flag picture + country name (emoji flags don't render on Windows). */
export function CountryFlag({ code, showName = true }: { code: string | null | undefined; showName?: boolean }) {
  const cc = code && /^[a-z]{2}$/i.test(code) ? code.toLowerCase() : null;
  return (
    <span className="inline-flex items-center gap-1.5" title={countryName(code)}>
      {cc ? (
        // eslint-disable-next-line @next/next/no-img-element -- tiny static flag from a public CDN
        <img src={`https://flagcdn.com/20x15/${cc}.png`} width={20} height={15} alt="" className="h-[15px] w-5 rounded-[2px] object-cover ring-1 ring-black/10" loading="lazy" />
      ) : null}
      {showName ? <span>{countryName(code)}</span> : null}
    </span>
  );
}
