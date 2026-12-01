"use client";

import { useEffect, useRef, useState } from "react";

/** Counts up from 0 to `value` once when first shown (instant for reduced motion). */
export function CountUp({ value, duration = 900, delay = 0 }: { value: number; duration?: number; delay?: number }) {
  const [shown, setShown] = useState(0);
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || value <= 0) {
      const t = setTimeout(() => setShown(value), 0);
      return () => clearTimeout(t);
    }
    let raf = 0;
    const startAt = performance.now() + delay;
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - startAt) / duration));
      // ease-out cubic
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, delay]);

  return <>{shown.toLocaleString()}</>;
}
