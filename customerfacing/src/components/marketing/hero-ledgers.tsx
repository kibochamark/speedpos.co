"use client";

import { useEffect, useRef, useState } from "react";
import { CircleCheck } from "lucide-react";
import { CountUpKes } from "./count-up";

const LEDGERS = [
  {
    label: "Customer credit",
    value: 48200,
    sub: "Oldest unpaid: 11 days",
  },
  {
    label: "Staff commission",
    value: 6350,
    sub: "Accrued this week",
  },
  {
    label: "Till cash",
    value: 112400,
    sub: "Counted at close",
  },
];

export function HeroLedgers() {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.35 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="mx-auto w-full max-w-3xl">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {LEDGERS.map((ledger, i) => (
          <div
            key={ledger.label}
            className={`rounded-md border border-border bg-card px-5 py-4 transition-all duration-700 ease-out motion-reduce:transition-none ${
              visible
                ? "translate-y-0 opacity-100"
                : "translate-y-3 opacity-0"
            }`}
            style={{ transitionDelay: visible ? `${i * 120}ms` : "0ms" }}
          >
            <p className="text-body-xs text-muted-foreground">
              {ledger.label}
            </p>
            <p className="mt-1 text-body-lg font-semibold text-foreground">
              <CountUpKes
                value={ledger.value}
                active={visible}
                delayMs={i * 120}
              />
            </p>
            <p className="mt-1 text-caption text-muted-foreground">
              {ledger.sub}
            </p>
          </div>
        ))}
      </div>

      <svg
        viewBox="0 0 600 72"
        className="mx-auto block h-12 w-full max-w-3xl sm:h-16"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {[100, 300, 500].map((x, i) => (
          <path
            key={x}
            d={`M ${x} 0 L 300 72`}
            fill="none"
            stroke="var(--brand-accent)"
            strokeWidth={2}
            pathLength={1}
            className="transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
            style={{
              strokeDasharray: 1,
              strokeDashoffset: visible ? 0 : 1,
              transitionDelay: visible ? `${420 + i * 100}ms` : "0ms",
            }}
          />
        ))}
      </svg>

      <div
        className={`mx-auto flex max-w-sm items-center justify-center gap-2 rounded-md border px-5 py-4 text-center transition-all duration-500 ease-out motion-reduce:transition-none ${
          visible
            ? "scale-100 opacity-100 border-[var(--brand-accent)] bg-[color-mix(in_oklch,var(--brand-accent),transparent_92%)]"
            : "scale-95 opacity-0 border-border bg-card"
        }`}
        style={{ transitionDelay: visible ? "740ms" : "0ms" }}
      >
        <CircleCheck
          className="size-5 shrink-0 text-[var(--brand-accent)]"
          strokeWidth={2}
        />
        <div className="text-left">
          <p className="text-body-sm font-semibold text-foreground">
            Salio lako ni sawa.
          </p>
          <p className="text-caption text-muted-foreground">
            Your balance is right — every rail, reconciled.
          </p>
        </div>
      </div>

      <p className="mt-4 text-center text-caption text-muted-foreground">
        Jane&apos;s Electronics, Thursday close — illustrative data.
      </p>
    </div>
  );
}
