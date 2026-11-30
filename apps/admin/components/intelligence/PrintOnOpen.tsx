"use client";

import { useEffect } from "react";

/** Toolbar for a print-ready document page: opens the print dialog once on arrival (Save as PDF) and offers it again. */
export function PrintOnOpen({ fileName, backHref }: { fileName: string; backHref: string }) {
  useEffect(() => {
    const original = document.title;
    // Chrome suggests the document title as the PDF file name.
    document.title = fileName;
    const t = setTimeout(() => window.print(), 600);
    return () => {
      clearTimeout(t);
      document.title = original;
    };
  }, [fileName]);

  return (
    <div data-print-hide className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm">
      <a href={backHref} className="font-semibold text-text hover:text-brand-primary">
        ← Back
      </a>
      <span className="hidden text-text-muted sm:inline">In the print window choose “Save as PDF”.</span>
      <button type="button" onClick={() => window.print()} className="h-9 rounded-[10px] bg-brand-primary px-4 font-semibold text-white hover:bg-brand-primary-hover">
        Download PDF
      </button>
    </div>
  );
}
