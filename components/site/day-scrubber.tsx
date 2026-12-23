"use client";

import Image, { type StaticImageData } from "next/image";
import { useEffect, useState } from "react";
import { Slider } from "@/components/ui/slider";
import day00 from "@/public/images/day-00.webp";
import day06 from "@/public/images/day-06.webp";
import day09 from "@/public/images/day-09.webp";
import day13 from "@/public/images/day-13.webp";
import day17 from "@/public/images/day-17.webp";
import day18 from "@/public/images/day-18.webp";
import day19 from "@/public/images/day-19.webp";
import { Direction } from "./direction";
import type { Dict } from "@/lib/i18n/en";
import { fill } from "@/lib/i18n/fill";

const FRAMES: [number, string][] = [[0, "00"], [6.3, "06"], [9, "09"], [13, "13"], [17.2, "17"], [17.95, "18"], [19, "19"], [24, "00"]];

// Static imports carry a content hash, so a recaptured frame is never served from an old cache.
const IMAGES: Record<string, StaticImageData> = { "00": day00, "06": day06, "09": day09, "13": day13, "17": day17, "18": day18, "19": day19 };

export function DayScrubber({ t }: { t: Dict["preview"]["day"] }) {
  const [hour, setHour] = useState(18);
  // The first frame paints alone; the rest load once the page is idle.
  const [rest, setRest] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setRest(true), 1200);
    return () => clearTimeout(id);
  }, []);
  const clock = `${String(Math.floor(hour) % 24).padStart(2, "0")}:${String(Math.floor((hour % 1) * 60 + 0.01)).padStart(2, "0")}`;
  let k = 0;
  while (k < FRAMES.length - 2 && hour >= FRAMES[k + 1][0]) k++;
  const mix = (hour - FRAMES[k][0]) / (FRAMES[k + 1][0] - FRAMES[k][0]);

  return (
    <div>
      <div aria-label={fill(t.alt, { hour: clock })} className="relative aspect-[4/3] overflow-hidden rounded-md bg-ink sm:aspect-video" role="img">
        {(rest ? ["18", "00", "06", "09", "13", "17", "19"] : ["18"]).map((id) => {
          const base = FRAMES[k][1] === id;
          const over = FRAMES[k + 1][1] === id;
          return <Image alt="" className="object-cover" fetchPriority={id === "18" ? "high" : "auto"} fill key={id} loading="eager" preload={id === "18"} sizes="(min-width: 1280px) 1280px, 100vw" src={IMAGES[id]} style={{ opacity: base ? 1 : over ? mix : 0, zIndex: over ? 2 : base ? 1 : 0 }} />;
        })}
        <span className="heading absolute start-5 bottom-4 z-10 text-4xl tabular-nums [text-shadow:0_1px_10px_#000a] sm:text-6xl" dir="ltr">{clock}</span>
      </div>
      <div dir="ltr"><Direction dir="ltr">
        <Slider className="py-5" getAriaLabel={() => t.label} getAriaValueText={() => clock} max={23.9} min={0} onValueChange={(v) => { setRest(true); setHour(v as number); }} step={0.1} value={hour} />
      </Direction></div>
    </div>
  );
}
