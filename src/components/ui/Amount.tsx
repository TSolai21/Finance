"use client";

import { mask, useAmountPrivacy } from "@/store/amountPrivacy";
import { useLayoutEffect, useRef } from "react";

const format = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const rupees = (n: number) => "₹" + format.format(n);

export function Amount({ value }: { value: number }) {
  const hidden = useAmountPrivacy((s) => s.hidden);
  const label = useRef<HTMLSpanElement>(null);
  const displayed = useRef(0);
  const initial = useRef(true);

  useLayoutEffect(() => {
    const node = label.current;
    if (!node) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const from = displayed.current;
    const duration = initial.current ? 850 : 360;
    initial.current = false;
    let frame = 0;
    function paint(n: number) {
      displayed.current = n;
      node!.textContent = rupees(n);
    }
    function finish() {
      cancelAnimationFrame(frame);
      paint(value);
    }
    if (
      document.documentElement.dataset.reduce === "yes" ||
      motion.matches ||
      value === from ||
      !Number.isFinite(value)
    ) {
      finish();
      return;
    }
    const start = performance.now();
    function step(now: number) {
      const t = Math.max(0, (now - start) / duration);
      if (t >= 1) return finish();
      paint(Math.round(from + (value - from) * (1 - (1 - t) ** 3)));
      frame = requestAnimationFrame(step);
    }
    paint(from);
    frame = requestAnimationFrame(step);
    motion.addEventListener("change", finish);
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", finish);
    };
  }, [value, hidden]);
  if (hidden)
    return (
      <span className="ram-total" aria-label="Amount hidden">
        {mask}
      </span>
    );

  return (
    <span className="ram-total">
      <span className="ram-final">{rupees(value)}</span>
      <span aria-hidden="true" ref={label}>
        {rupees(value)}
      </span>
    </span>
  );
}
