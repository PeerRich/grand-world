"use client";

import { useState } from "react";
import { button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CRITICS, FINDINGS, review, type FindingId } from "@/lib/council";
import { PASS } from "@/lib/economy";
import { fill } from "@/lib/i18n/fill";
import type { Dict } from "@/lib/i18n/en";
import { num, type Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

export function CouncilReview({ t, locale }: { t: Dict["contribute"]["council"]; locale: Locale }) {
  const [fixed, setFixed] = useState<ReadonlySet<FindingId>>(new Set());
  const { scores, verdict } = review(fixed);
  const tone = { rejected: "text-brake", changes: "text-sodium", accepted: "text-signal" }[verdict];
  const toggle = (id: FindingId, on: boolean) => {
    const next = new Set(fixed);
    if (on) next.add(id);
    else next.delete(id);
    setFixed(next);
  };

  return (
    <div className="border bg-ink">
      <p className="border-b px-5 py-4 font-semibold sm:px-8">{t.pr}</p>
      <div className="grid lg:grid-cols-2 lg:divide-x">
        <div className="p-5 sm:p-8">
          <div className="flex items-center justify-between gap-4">
            <h3 className="heading text-xl">{t.findings}</h3>
            <button className={button({ variant: "outline", size: "sm" })} onClick={() => setFixed(fixed.size === FINDINGS.length ? new Set() : new Set(FINDINGS.map((f) => f.id)))} type="button">
              {fixed.size === FINDINGS.length ? t.reset : t.fixAll}
            </button>
          </div>
          <ul className="mt-4 divide-y border-y">
            {FINDINGS.map((f) => (
              <li key={f.id}>
                <label className="flex min-h-14 cursor-pointer items-start gap-3.5 py-3.5">
                  <Checkbox checked={fixed.has(f.id)} className="mt-1 size-5 sm:size-5" onCheckedChange={(on) => toggle(f.id, on)} />
                  <span>
                    <span className={cn("transition-colors", fixed.has(f.id) && "text-muted-foreground line-through")}>{t.items[f.id]}</span>
                    <span className="block text-muted-foreground text-sm">{t.critics[f.critic]}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
        <div className="border-t p-5 sm:p-8 lg:border-t-0">
          <div className="flex items-center justify-between gap-4 lg:min-h-10">
            <h3 className="heading text-xl">{t.scores}</h3>
            <span className="text-muted-foreground text-sm">{fill(t.passMark, { pass: PASS })}</span>
          </div>
          <dl className="mt-4 space-y-4">
            {CRITICS.map((c) => (
              <div key={c}>
                <div className="flex justify-between gap-4"><dt>{t.critics[c]}</dt><dd className={cn("font-bold tabular-nums", scores[c] >= PASS ? "text-signal" : "text-brake")}>{num(locale, scores[c])}</dd></div>
                <div aria-hidden="true" className="relative mt-1.5 h-2 bg-raised">
                  <div className={cn("h-full origin-left transition-transform duration-200 ease-out rtl:origin-right", scores[c] >= PASS ? "bg-signal" : "bg-brake")} style={{ transform: `scaleX(${scores[c] / 100})` }} />
                  <span className="-inset-y-1 absolute w-0.5 bg-foreground" style={{ insetInlineStart: `${PASS}%` }} />
                </div>
              </div>
            ))}
          </dl>
          <div aria-live="polite" className="mt-7 border-t pt-5">
            <p className={cn("display text-4xl", tone)}>{t.verdict[verdict]}</p>
            <p className="mt-2 min-h-[3.4em] text-muted-foreground">{fill(t.why[verdict], { pass: PASS })}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
