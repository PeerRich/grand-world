"use client";

import { useEffect, useRef, useState } from "react";
import { button } from "@/components/ui/button";
import { BLOCK, blockAt, districtName } from "@/lib/game/city";
import { fill } from "@/lib/i18n/fill";
import type { Dict } from "@/lib/i18n/en";
import { num, type Locale } from "@/lib/i18n/config";

/** Street corners of the prototype city, in block units. */
const STOPS = [[-5, 1], [-2, -2], [1, 2], [4, -1], [7, 1], [8, -3]].map(([i, j]) => ({ i, j, name: districtName(i, j) }));
const X0 = -7;
const Y0 = -4;
const COLS = 17;
const ROWS = 8;
const KMH = 24;

export function TaxiRide({ t, locale }: { t: Dict["preview"]["taxi"]; locale: Locale }) {
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(4);
  const [progress, setProgress] = useState(0);
  const [riding, setRiding] = useState(false);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const a = STOPS[from];
  const b = STOPS[to];
  const turn = { i: Math.round((a.i + b.i) / 2), j: 0 };
  const points = [[a.i, a.j], [turn.i, a.j], [turn.i, b.j], [b.i, b.j]];
  const legs = points.slice(1).map((p, n) => Math.abs(p[0] - points[n][0]) + Math.abs(p[1] - points[n][1]));
  const blocks = legs.reduce((s, x) => s + x, 0);
  const km = (blocks * BLOCK) / 1000;

  let left = progress * blocks;
  let cab = points[0];
  for (let n = 0; n < legs.length; n++) {
    if (left <= legs[n] || n === legs.length - 1) {
      const k = legs[n] ? Math.min(1, left / legs[n]) : 1;
      cab = [points[n][0] + (points[n + 1][0] - points[n][0]) * k, points[n][1] + (points[n + 1][1] - points[n][1]) * k];
      break;
    }
    left -= legs[n];
  }

  const stop = () => {
    cancelAnimationFrame(raf.current);
    setRiding(false);
  };
  const pick = (set: (n: number) => void, other: number, n: number, setOther: (n: number) => void, current: number) => {
    stop();
    setProgress(0);
    if (n === other) setOther(current);
    set(n);
  };
  const ride = () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setProgress(1);
    setRiding(true);
    const t0 = performance.now();
    const ms = 600 + blocks * 230;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setProgress(k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
      if (k < 1) raf.current = requestAnimationFrame(step);
      else setRiding(false);
    };
    raf.current = requestAnimationFrame(step);
  };
  const arrived = progress === 1;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.7fr_1fr] lg:gap-12">
      <svg aria-label={t.mapLabel} className="w-full rounded-md bg-ink" direction="ltr" role="img" viewBox={`${X0 - 0.2} ${Y0 - 0.2} ${COLS + 0.4} ${ROWS + 0.4}`}>
        {Array.from({ length: COLS * ROWS }, (_, n) => {
          const i = X0 + (n % COLS);
          const j = Y0 + Math.floor(n / COLS);
          const block = blockAt(i, j);
          return block.park ? (
            <rect fill="#24402f" height=".84" key={n} width=".84" x={i + 0.08} y={j + 0.08} />
          ) : (
            block.solids.map((s, k) => {
              const height = Math.max(...block.boxes.filter((o) => o.x > s.x0 && o.x < s.x1 && o.z > s.z0 && o.z < s.z1).map((o) => o.y + o.h));
              return <rect fill={`hsl(196 ${22 - height * 0.05}% ${12 + Math.min(22, height * 0.17)}%)`} height={(s.z1 - s.z0) / BLOCK - 0.02} key={`${n}-${k}`} width={(s.x1 - s.x0) / BLOCK - 0.02} x={s.x0 / BLOCK} y={s.z0 / BLOCK} />;
            })
          );
        })}
        <polyline fill="none" points={points.map((p) => p.join()).join(" ")} stroke="var(--foreground)" strokeDasharray=".16 .12" strokeOpacity=".75" strokeWidth=".07" />
        <polyline fill="none" pathLength="1" points={points.map((p) => p.join()).join(" ")} stroke="var(--sodium)" strokeDasharray={`${progress} 2`} strokeWidth=".14" />
        {STOPS.map((s, n) => (
          <g className="cursor-pointer" key={n} onClick={() => n !== from && pick(setTo, from, n, setFrom, to)}>
            <circle cx={s.i} cy={s.j} fill="transparent" r=".7" />
            <rect fill={n === from || n === to ? "var(--sodium)" : "var(--ink)"} height=".34" stroke="var(--sodium)" strokeWidth=".07" width=".34" x={s.i - 0.17} y={s.j - 0.17} />
          </g>
        ))}
        <circle cx={cab[0]} cy={cab[1]} fill="var(--foreground)" r=".2" stroke="var(--ink)" strokeWidth=".08" />
      </svg>
      <div>
        <div className="grid gap-4 xs:grid-cols-2 lg:grid-cols-1">
          <label className="block"><span className="text-muted-foreground">{t.from}</span>
            <select className="field mt-1" onChange={(e) => pick(setFrom, to, +e.target.value, setTo, from)} value={from}>{STOPS.map((s, n) => <option key={n} value={n}>{s.name}</option>)}</select>
          </label>
          <label className="block"><span className="text-muted-foreground">{t.to}</span>
            <select className="field mt-1" onChange={(e) => pick(setTo, from, +e.target.value, setFrom, to)} value={to}>{STOPS.map((s, n) => <option key={n} value={n}>{s.name}</option>)}</select>
          </label>
        </div>
        <dl className="mt-5 flex gap-10 border-y py-4">
          <div><dt className="text-muted-foreground">{t.distance}</dt><dd className="heading text-2xl tabular-nums">{fill(t.km, { n: num(locale, km, { maximumFractionDigits: 1, minimumFractionDigits: 1 }) })}</dd></div>
          <div><dt className="text-muted-foreground">{t.ride}</dt><dd className="heading text-2xl tabular-nums">{fill(t.minutes, { n: num(locale, Math.max(1, Math.round((km / KMH) * 60))) })}</dd></div>
        </dl>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {riding ? (
            <button className={button({ variant: "outline" })} onClick={() => { stop(); setProgress(1); }} type="button">{t.skip}</button>
          ) : (
            <button className={button()} onClick={ride} type="button">{arrived ? t.again : t.go}</button>
          )}
          <p aria-live="polite" className="font-semibold text-signal">{arrived ? t.arrived : ""}</p>
        </div>
      </div>
    </div>
  );
}
