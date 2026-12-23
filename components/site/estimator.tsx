"use client";

import { useState } from "react";
import { button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { credits, PASS, type Work } from "@/lib/economy";
import { fill } from "@/lib/i18n/fill";
import type { Dict } from "@/lib/i18n/en";
import { num, type Locale } from "@/lib/i18n/config";

export function Estimator({ t, unit, locale }: { t: Dict["contribute"]["estimate"]; unit: string; locale: Locale }) {
  const [work, setWork] = useState<Work>("new");
  const [amount, setAmount] = useState(3);
  const [quality, setQuality] = useState(94);
  const [bounty, setBounty] = useState(1.5);
  const total = credits(work, amount, quality, bounty);
  const compute = work === "compute";
  const row = (label: string, shown: string, value: number, set: (n: number) => void, min: number, max: number, step: number) => (
    <div>
      <div className="flex justify-between"><span className="text-muted-foreground">{label}</span><span className="font-semibold tabular-nums" dir="ltr">{shown}</span></div>
      <Slider className="py-3" getAriaLabel={() => label} getAriaValueText={() => shown} max={max} min={min} onValueChange={(v) => set(v as number)} step={step} value={value} />
    </div>
  );
  return (
    <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:items-center lg:gap-16">
      <div>
        <div aria-label={t.work} className="flex flex-wrap gap-2" role="group">
          {(["new", "improve", "compute"] as Work[]).map((w) => (
            <button aria-pressed={w === work} className={button({ variant: "outline", size: "sm", className: "aria-pressed:border-sodium aria-pressed:text-sodium" })} key={w} onClick={() => setWork(w)} type="button">{t[w]}</button>
          ))}
        </div>
        <div className="mt-7 space-y-4">
          {row(compute ? t.hours : t.sectors, num(locale, amount), amount, setAmount, 1, 20, 1)}
          {!compute && row(t.quality, num(locale, quality), quality, setQuality, 70, 100, 1)}
          {!compute && row(t.bounty, `×${num(locale, bounty, { minimumFractionDigits: 2 })}`, bounty, setBounty, 1, 2, 0.05)}
        </div>
      </div>
      <div aria-live="polite">
        <p className="text-muted-foreground">{t.result}</p>
        <p className="display text-6xl text-sodium tabular-nums sm:text-7xl">{num(locale, total)}</p>
        <p className="mt-1 text-lg">{unit}</p>
        <p className="mt-3 min-h-[3.2em] text-brake">{!compute && quality < PASS ? fill(t.below, { pass: PASS }) : ""}</p>
      </div>
    </div>
  );
}
