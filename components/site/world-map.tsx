"use client";

import { MaximizeIcon, MinusIcon, PlusIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { button } from "@/components/ui/button";
import type { Dict } from "@/lib/i18n/en";
import { fill } from "@/lib/i18n/fill";
import { num, type Locale } from "@/lib/i18n/config";
import { COLORS, MAP, TERRITORIES, UNCLAIMED, type Territory } from "@/lib/map";
import { REPO } from "@/lib/site";
import { cn } from "@/lib/utils";
import { Cells, Fog } from "./map-layers";

type View = { x: number; y: number; w: number };
const FULL_ASPECT = MAP.cols / MAP.rows;
const MIN_W = 18;
type Filter = "all" | Territory["status"];

export function WorldMap({ t, locale, sample }: { t: Dict["world"]; locale: Locale; sample: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const [aspect, setAspect] = useState(FULL_ASPECT);
  const [view, setView] = useState<View>({ x: MAP.cols / 2, y: MAP.rows / 2, w: MAP.cols });
  const viewRef = useRef(view);
  const [selected, setSelected] = useState("lisbon");
  const [hover, setHover] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const anim = useRef(0);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);

  const detail = useRef<HTMLDivElement>(null);
  /** Widest view that never shows empty space above or below the map. Zooming out goes past it. */
  const widest = useCallback((a: number) => Math.min(MAP.cols, MAP.rows * a), []);
  const clamp = useCallback(
    (v: View, a = aspect): View => {
      const w = Math.min(MAP.cols, Math.max(MIN_W, v.w));
      const h = w / a;
      const hold = (p: number, half: number, size: number) => (half * 2 >= size ? size / 2 : Math.min(size - half, Math.max(half, p)));
      return { w, x: hold(v.x, w / 2, MAP.cols), y: hold(v.y, h / 2, MAP.rows) };
    },
    [aspect],
  );
  const apply = useCallback((v: View) => {
    viewRef.current = v;
    setView(v);
  }, []);

  useEffect(() => {
    const el = svg.current!;
    const ro = new ResizeObserver(() => {
      const a = el.clientWidth / el.clientHeight;
      const wasWide = viewRef.current.w >= MAP.cols - 0.01;
      setAspect(a);
      apply(clamp(wasWide ? { x: 70, y: MAP.rows / 2, w: widest(a) } : viewRef.current, a));
    });
    ro.observe(el);
    return () => ro.disconnect();
    // The observer only needs to be set up once; clamp receives the live aspect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => cancelAnimationFrame(anim.current), []);

  const glide = (to: View) => {
    cancelAnimationFrame(anim.current);
    const end = clamp(to);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return apply(end);
    const start = viewRef.current;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 320);
      const e = 1 - (1 - k) ** 4;
      apply({ x: start.x + (end.x - start.x) * e, y: start.y + (end.y - start.y) * e, w: start.w * (end.w / start.w) ** e });
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  };

  const choose = (item: Territory, focus: boolean) => {
    setSelected(item.id);
    if (!focus) return;
    glide({ x: item.cx, y: item.cy, w: Math.min(viewRef.current.w, 52) });
    // On a phone the list sits below the details, so bring the answer into view.
    const box = detail.current!.getBoundingClientRect();
    if (box.top < 64 || box.top > innerHeight - 160) {
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      detail.current!.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    }
  };

  const onMove = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    if (!p) return;
    const scale = viewRef.current.w / svg.current!.clientWidth;
    const all = [...pointers.current.values()];
    const spread = () => (all.length > 1 ? Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y) : 0);
    const before = spread();
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    moved.current += Math.abs(dx) + Math.abs(dy);
    const v = viewRef.current;
    const zoom = before ? before / Math.max(1, spread()) : 1;
    if (moved.current > 5) apply(clamp({ x: v.x - (dx * scale) / all.length, y: v.y - (dy * scale) / all.length, w: v.w * zoom }));
  };
  const release = (e: React.PointerEvent) => pointers.current.delete(e.pointerId);

  const h = view.w / aspect;
  const now = TERRITORIES.find((x) => x.id === selected)!;
  const place = (id: string) => t.places[id as keyof typeof t.places];
  const zoomed = view.w < widest(aspect) - 0.5;
  const tag = TERRITORIES.find((x) => x.id === (hover ?? selected))!;
  const statusColor = { held: "text-signal", contested: "text-brake", open: "text-foreground" }[now.status];
  const list = TERRITORIES.filter((x) => filter === "all" || x.status === filter);

  return (
    <div className="border-y bg-ink">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="relative">
          <svg
            aria-label={t.mapLabel}
            className={cn("block aspect-[4/5] max-h-[70svh] w-full select-none sm:aspect-[150/68] sm:max-h-none", "touch-pan-y", zoomed && "cursor-grab active:cursor-grabbing")}
            onPointerCancel={release}
            onPointerDown={(e) => {
              if (e.pointerType === "mouse" && e.button !== 0) return;
              cancelAnimationFrame(anim.current);
              if (!pointers.current.size) moved.current = 0;
              pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            }}
            onPointerLeave={release}
            onPointerMove={onMove}
            onPointerUp={release}
            preserveAspectRatio="xMidYMid slice"
            ref={svg}
            role="img"
            viewBox={`${view.x - view.w / 2} ${view.y - h / 2} ${view.w} ${h}`}
          >
            <Fog id="grid" />
            {TERRITORIES.map((item) => {
              const dim = filter !== "all" && item.status !== filter;
              const r = 2.7;
              return (
                <g
                  className="cursor-pointer transition-opacity duration-150"
                  key={item.id}
                  onClick={() => moved.current <= 5 && choose(item, false)}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setHover(item.id)}
                  onPointerLeave={() => setHover(null)}
                  opacity={dim ? 0.22 : 1}
                >
                  <circle cx={item.cx} cy={item.cy} fill="transparent" r={r} />
                  <Cells t={item} />
                  {item.id === selected && <rect fill="none" height={r * 2.2} stroke="var(--foreground)" strokeWidth=".18" width={r * 2.2} x={item.cx - r * 1.1} y={item.cy - r * 1.1} />}
                </g>
              );
            })}
            <text
              className="pointer-events-none font-semibold"
              direction="ltr"
              fill="var(--foreground)"
              fontSize={(view.w * 13) / 900 + 0.5}
              paintOrder="stroke"
              stroke="var(--ink)"
              strokeWidth=".5"
              textAnchor="middle"
              x={tag.cx}
              y={tag.cy - 3.6}
            >
              {place(tag.id)}
            </text>
          </svg>
          <div className="absolute end-3 top-3 flex gap-1.5">
            <button aria-label={t.zoomIn} className={button({ variant: "outline", size: "icon", className: "bg-ink" })} onClick={() => glide({ ...viewRef.current, w: viewRef.current.w / 1.7 })} type="button"><PlusIcon /></button>
            <button aria-label={t.zoomOut} className={button({ variant: "outline", size: "icon", className: "bg-ink" })} onClick={() => glide({ ...viewRef.current, w: viewRef.current.w * 1.7 })} type="button"><MinusIcon /></button>
            <button aria-label={t.reset} className={button({ variant: "outline", size: "icon", className: "bg-ink" })} onClick={() => glide({ x: 70, y: MAP.rows / 2, w: MAP.cols })} type="button"><MaximizeIcon /></button>
          </div>
        </div>

        <div aria-live="polite" className="scroll-mt-20 border-t p-5 lg:border-s lg:p-7 lg:border-t-0" ref={detail}>
          <p className="mb-4 border-sodium border-s-2 ps-3 text-base">{sample}</p>
          <h2 className="heading text-3xl">{place(now.id)}</h2>
          <p className={cn("mt-1 font-semibold", statusColor)}>
            {t[now.status]}
            {now.challenger && <span className="block font-normal text-base text-muted-foreground">{fill(t.versus, { name: t.factions[now.challenger] })}</span>}
          </p>
          <div aria-hidden="true" className="mt-5 grid grid-cols-10 gap-[3px]" dir="ltr">
            {Array.from({ length: 50 }, (_, n) => (
              <span className="h-2.5" key={n} style={{ background: n < now.modeled / 2 ? (now.faction ? COLORS[now.faction] : UNCLAIMED) : "var(--raised)" }} />
            ))}
          </div>
          <dl className="mt-5 divide-y border-y [&>div]:flex [&>div]:items-baseline [&>div]:justify-between [&>div]:gap-4 [&>div]:py-2.5 [&_dd]:text-end [&_dd]:font-semibold [&_dt]:text-muted-foreground">
            <div><dt>{t.modeled}</dt><dd className="tabular-nums">{num(locale, now.modeled / 100, { style: "percent" })}</dd></div>
            <div><dt>{t.contributors}</dt><dd className="tabular-nums">{num(locale, now.contributors)}</dd></div>
            <div><dt>{t.control}</dt><dd>{now.faction ? t.factions[now.faction] : t.nobody}</dd></div>
            <div><dt>{t.bounty}</dt><dd className="text-sodium tabular-nums" dir="ltr">×{num(locale, now.bounty)}</dd></div>
          </dl>
          <a className={button({ className: "mt-6 w-full" })} href={`${REPO}/issues/new?title=${encodeURIComponent(`Claim: ${now.id} <sector>`)}`}>{t.claim}</a>
        </div>
      </div>

      <div className="border-t">
        <div className="wrap py-6">
          <div aria-label={t.filter} className="flex flex-wrap gap-2" role="group">
            {(["all", "held", "contested", "open"] as Filter[]).map((f) => (
              <button aria-pressed={filter === f} className={button({ variant: "outline", size: "sm", className: "aria-pressed:border-sodium aria-pressed:text-sodium" })} key={f} onClick={() => setFilter(f)} type="button">{t[f]}</button>
            ))}
          </div>
          <ul className="mt-5 grid grid-cols-1 gap-x-8 xs:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {list.map((item) => (
              <li key={item.id}>
                <button aria-pressed={item.id === selected} className="group flex min-h-11 w-full cursor-pointer items-center gap-3 border-b text-start outline-none hover:text-sodium focus-visible:ring-2 focus-visible:ring-ring aria-pressed:text-sodium" onClick={() => choose(item, true)} type="button">
                  <span aria-hidden="true" className="size-2.5 shrink-0" style={{ background: item.faction ? COLORS[item.faction] : UNCLAIMED }} />
                  <span className="grow">{place(item.id)}</span>
                  <span className="text-muted-foreground text-sm tabular-nums">{num(locale, item.modeled / 100, { style: "percent" })}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
