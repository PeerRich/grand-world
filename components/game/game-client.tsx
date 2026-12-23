"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ArrowDownIcon, ArrowLeftIcon, ArrowRightIcon, ArrowUpIcon, CarTaxiFrontIcon, ClockIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { button } from "@/components/ui/button";
import { BLOCK, blockAt } from "@/lib/game/city";
import type { Game, Hud } from "@/lib/game/engine";
import type { Dict } from "@/lib/i18n/en";
import { fill } from "@/lib/i18n/fill";
import { num, type Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

type T = Dict["play"];
const REACH = 3; // blocks shown around the player on the taxi map

export function GameClient({ t, locale, home }: { t: T; locale: Locale; home: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "playing" | "unsupported">("loading");
  const [hud, setHud] = useState<Hud | null>(null);
  const [taxi, setTaxi] = useState(false);
  const [cut, setCut] = useState(false);

  useEffect(() => {
    let gone = false;
    import("@/lib/game/engine")
      .then(({ Game }) => {
        if (gone) return;
        const q = new URLSearchParams(location.search);
        const at = (k: string) => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : undefined);
        const spawn = Object.fromEntries(Object.entries({ x: at("x"), z: at("z"), heading: at("h"), hour: at("t") }).filter(([, v]) => v !== undefined));
        const g = new Game(canvas.current!, { spawn });
        g.onHud = setHud;
        game.current = g;
        setPhase("ready");
      })
      .catch((error) => {
        console.error("Prototype failed to start:", error);
        if (!gone) setPhase("unsupported");
      });
    return () => {
      gone = true;
      game.current?.dispose();
      game.current = null;
    };
  }, []);

  // The city idles behind the title card and the taxi map; input waits for play.
  useEffect(() => {
    if (game.current) game.current.active = phase === "playing" && !taxi;
  }, [phase, taxi]);

  const skipTime = useCallback(() => game.current?.setHour((hud?.hour ?? 18) + 3), [hud]);
  useEffect(() => {
    if (phase !== "playing") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "KeyT") setTaxi((v) => !v);
      if (e.code === "KeyN" && !taxi) skipTime();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, taxi, skipTime]);

  const ride = (i: number, j: number) => {
    setTaxi(false);
    setCut(true);
    setTimeout(() => {
      game.current?.taxi(i, j);
      setCut(false);
    }, 320);
  };

  const clock = hud && `${String(Math.floor(hud.hour)).padStart(2, "0")}:${String(Math.floor((hud.hour % 1) * 60)).padStart(2, "0")}`;
  const playing = phase === "playing";

  return (
    <main className="fixed inset-0 select-none overflow-hidden overscroll-none bg-ink [-webkit-touch-callout:none]" dir="ltr">
      <canvas aria-label={t.title} className="absolute inset-0 size-full touch-none outline-none" onPointerMove={(e) => e.buttons && hud?.onFoot && game.current?.look2(e.movementX, e.movementY)} ref={canvas} role="img" tabIndex={-1} />
      <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 bg-black transition-opacity duration-300", cut ? "opacity-100" : "opacity-0")} />

      {!playing && (
        <div className="absolute inset-0 flex flex-col justify-end overflow-y-auto bg-ink/72">
          <div className="wrap py-10 sm:py-16" dir={locale === "ar" ? "rtl" : "ltr"}>
            <h1 className="display max-w-[14ch] text-[clamp(2.4rem,6vw,5rem)]">{t.title}</h1>
            <p className="mt-4 max-w-[48ch] text-lg">{phase === "unsupported" ? t.unsupported : t.intro}</p>
            {phase !== "unsupported" && (
              <dl className="mt-7 hidden flex-wrap gap-x-10 gap-y-3 pointer-fine:flex">
                {([["W A S D", t.keys.drive], ["Space", t.keys.brake], ["F", t.keys.foot], ["T", t.keys.map], ["N", t.keys.time]] as const).map(([k, v]) => (
                  <div className="flex items-center gap-3" key={k}><dt><kbd className="inline-block rounded-sm border border-foreground/40 px-2 py-0.5 font-sans font-semibold text-sm" dir="ltr">{k}</kbd></dt><dd>{v}</dd></div>
                ))}
              </dl>
            )}
            {phase !== "unsupported" && (
              <ul className="mt-6 hidden space-y-2 pointer-coarse:block [&_li]:flex [&_li]:items-center [&_li]:gap-2 [&_svg]:size-5 [&_svg]:text-sodium">
                <li><ArrowLeftIcon /><ArrowRightIcon /><ArrowUpIcon /><ArrowDownIcon />{t.keys.drive}</li>
                <li><CarTaxiFrontIcon />{t.keys.map}</li>
                <li><ClockIcon />{t.keys.time}</li>
              </ul>
            )}
            <div className="mt-8 flex flex-wrap gap-3">
              {phase !== "unsupported" && (
                <button className={button({ className: "min-w-44" })} disabled={phase === "loading"} onClick={() => { setPhase("playing"); canvas.current?.focus(); }} type="button">
                  {phase === "loading" ? t.loading : t.start}
                </button>
              )}
              <Link className={button({ variant: "outline" })} href={home} prefetch={false}>{t.exit}</Link>
            </div>
          </div>
        </div>
      )}

      {playing && hud && (
        <>
          <div className="pointer-events-none absolute top-0 left-0 p-[max(1rem,env(safe-area-inset-top))] [text-shadow:0_1px_6px_#000c]">
            <p className="heading text-2xl sm:text-3xl">{hud.district}</p>
            <p className="font-semibold tabular-nums">{clock}</p>
            <p className="text-sm">{fill(t.surveyed, { n: num(locale, hud.surveyed) })}</p>
          </div>
          <div className="absolute top-0 right-0 flex gap-2 p-[max(1rem,env(safe-area-inset-top))]">
            <HudButton label={t.time} onClick={skipTime}><ClockIcon /></HudButton>
            <HudButton label={t.keys.map} onClick={() => setTaxi(true)}><CarTaxiFrontIcon /></HudButton>
            <Link aria-label={t.exit} className={button({ variant: "outline", size: "icon", className: "bg-ink/80" })} href={home} prefetch={false}><XIcon /></Link>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="pointer-events-auto hidden w-36 flex-wrap gap-2 pointer-coarse:flex">
              {!hud.onFoot && <Pad label={t.brake} set={(on) => game.current && (game.current.touch.brake = on)} wide><span className="font-semibold text-sm">{t.brake}</span></Pad>}
              <Pad label={t.left} set={(on) => game.current && (game.current.touch.steer = on ? 1 : 0)}><ArrowLeftIcon /></Pad>
              <Pad label={t.right} set={(on) => game.current && (game.current.touch.steer = on ? -1 : 0)}><ArrowRightIcon /></Pad>
            </div>
            <div className="pointer-coarse:hidden"><MiniMap game={game} hud={hud} /></div>
            <div className="flex flex-col items-end gap-3">
              {!hud.onFoot && (
                <p className="text-right [text-shadow:0_1px_6px_#000c]"><span className="display text-6xl tabular-nums sm:text-7xl">{num(locale, Math.round(hud.speed))}</span> <span className="font-semibold">{t.kmh}</span></p>
              )}
              {(!hud.onFoot || hud.nearCar) && (
                <button className={button({ variant: "outline", size: "sm", className: "pointer-events-auto bg-ink/80" })} onClick={(e) => { game.current?.toggleFoot(); e.currentTarget.blur(); }} type="button">
                  {hud.onFoot ? t.enter : t.walk}<kbd className="font-sans text-muted-foreground pointer-coarse:hidden">F</kbd>
                </button>
              )}
              {hud.onFoot && <p className="text-sm [text-shadow:0_1px_6px_#000c]">{t.look}</p>}
              <div className="pointer-events-auto hidden gap-2 pointer-coarse:flex">
                <Pad label={hud.onFoot ? t.back : t.reverse} set={(on) => game.current && (game.current.touch.throttle = on ? -1 : 0)}><ArrowDownIcon /></Pad>
                <Pad label={hud.onFoot ? t.forward : t.gas} set={(on) => game.current && (game.current.touch.throttle = on ? 1 : 0)}><ArrowUpIcon /></Pad>
              </div>
            </div>
          </div>
        </>
      )}

      <Dialog.Root onOpenChange={setTaxi} open={taxi && playing}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-ink/75" />
          <Dialog.Popup className="-translate-x-1/2 -translate-y-1/2 fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-1.5rem)] w-[min(34rem,calc(100vw-1.5rem))] overflow-y-auto rounded-md border bg-surface p-5 outline-none sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Dialog.Title className="heading text-2xl">{t.taxi}</Dialog.Title>
                <Dialog.Description className="mt-1 text-muted-foreground">{t.taxiHelp}</Dialog.Description>
              </div>
              <Dialog.Close aria-label={t.resume} className={button({ variant: "ghost", size: "icon" })}><XIcon /></Dialog.Close>
            </div>
            {hud && <TaxiGrid game={game} hud={hud} label={t.block} onPick={ride} />}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </main>
  );
}

function HudButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return <button aria-label={label} className={button({ variant: "outline", size: "icon", className: "bg-ink/80" })} onClick={(e) => { onClick(); e.currentTarget.blur(); }} title={label} type="button">{children}</button>;
}

/** Hold-to-press touch control. */
function Pad({ label, set, wide, children }: { label: string; set: (on: boolean) => void; wide?: boolean; children: React.ReactNode }) {
  return (
    <button
      aria-label={label}
      className={cn("flex size-[4.25rem] touch-none items-center justify-center rounded-md border border-foreground/40 bg-ink/65 active:bg-sodium active:text-ink [&_svg]:size-7", wide && "h-12 w-full")}
      onContextMenu={(e) => e.preventDefault()}
      onLostPointerCapture={() => set(false)}
      onPointerCancel={() => set(false)}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); set(true); }}
      onPointerUp={() => set(false)}
      type="button"
    >
      {children}
    </button>
  );
}

function shade(i: number, j: number, seen: boolean) {
  if (!seen) return "var(--raised)";
  const b = blockAt(i, j);
  if (b.park) return "#3d7a55";
  const top = Math.max(...b.boxes.map((x) => x.y + x.h));
  return `hsl(36 ${40 + Math.min(40, top * 0.25)}% ${34 + Math.min(30, top * 0.18)}%)`;
}

function MiniMap({ game, hud }: { game: React.RefObject<Game | null>; hud: Hud }) {
  const px = hud.x / BLOCK;
  const pz = hud.z / BLOCK;
  const ci = Math.floor(px);
  const cj = Math.floor(pz);
  const cells = [];
  for (let i = ci - 3; i <= ci + 3; i++) for (let j = cj - 3; j <= cj + 3; j++) cells.push([i, j]);
  return (
    <svg aria-hidden="true" className="size-40 rounded-md border border-foreground/30 bg-ink/85" viewBox={`${px - 2.4} ${pz - 2.4} 4.8 4.8`}>
      {cells.map(([i, j]) => <rect fill={shade(i, j, game.current?.surveyed.has(`${i},${j}`) ?? false)} height=".8" key={`${i},${j}`} width=".8" x={i + 0.1} y={j + 0.1} />)}
      <path d="M0 .26L.17 -.2L0 -.1L-.17 -.2Z" fill="var(--foreground)" stroke="var(--ink)" strokeWidth=".05" transform={`translate(${px} ${pz}) rotate(${(-hud.heading * 180) / Math.PI})`} />
    </svg>
  );
}

function TaxiGrid({ game, hud, label, onPick }: { game: React.RefObject<Game | null>; hud: Hud; label: string; onPick: (i: number, j: number) => void }) {
  const ci = Math.floor(hud.x / BLOCK);
  const cj = Math.floor(hud.z / BLOCK);
  const n = REACH * 2 + 1;
  return (
    <div className="mt-5 grid gap-1" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
      {Array.from({ length: n * n }, (_, k) => {
        const i = ci - REACH + (k % n);
        const j = cj - REACH + Math.floor(k / n);
        const here = i === ci && j === cj;
        return (
          <button
            aria-current={here ? "location" : undefined}
            aria-label={fill(label, { x: i, y: j })}
            className="aspect-square cursor-pointer outline-none transition-[filter] hover:brightness-150 focus-visible:ring-2 focus-visible:ring-foreground aria-[current]:ring-2 aria-[current]:ring-foreground"
            key={k}
            onClick={() => onPick(i, j)}
            style={{ background: shade(i, j, game.current?.surveyed.has(`${i},${j}`) ?? false) }}
            type="button"
          />
        );
      })}
    </div>
  );
}
