"use client";

import type { LeafletMouseEvent } from "leaflet";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CircleMarker, MapContainer, Polygon, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { button } from "@/components/ui/button";
import { CLAIM, quoteClaim } from "@/lib/claim-cost";
import { closeRing, geodesicAreaM2, openRing, parseRing, type LonLat, type Ring } from "@/lib/geo";
import type { Dict } from "@/lib/i18n/en";
import { fill } from "@/lib/i18n/fill";
import { num, type Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";
import "leaflet/dist/leaflet.css";

type PublicClaim = { id: string; ring: Ring; areaM2: number; amountUsd: number; name: string; label: string; createdAt: string };
type Mode = "idle" | "draw" | "edit";
type Checkout = "success" | "cancel" | null;

const OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const toLatLng = (ring: Ring) => openRing(ring).map(([lon, lat]) => [lat, lon] as [number, number]);

function ClickDraw({ active, onAdd }: { active: boolean; onAdd: (p: LonLat) => void }) {
  useMapEvents({
    click(e: LeafletMouseEvent) {
      if (!active) return;
      onAdd([e.latlng.lng, e.latlng.lat]);
    },
  });
  return null;
}

function FitClaim({ ring }: { ring: Ring | null }) {
  const map = useMap();
  useEffect(() => {
    if (!ring || ring.length < 3) return;
    const pts = toLatLng(ring);
    map.fitBounds(pts, { padding: [28, 28], maxZoom: 16, animate: !matchMedia("(prefers-reduced-motion: reduce)").matches });
  }, [map, ring]);
  return null;
}

function formatArea(locale: Locale, areaM2: number, t: Dict["fund"]) {
  if (areaM2 >= 1_000_000) return fill(t.km2, { n: num(locale, areaM2 / 1_000_000, { maximumFractionDigits: 3 }) });
  return fill(t.m2, { n: num(locale, areaM2, { maximumFractionDigits: 0 }) });
}

function money(locale: Locale, usd: number) {
  return num(locale, usd, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

/** Round each line to dollars, then put the leftover on the last line so the rows add up to the total. */
function displayLines(lines: { id: keyof Dict["fund"]["lines"]; usd: number }[], totalUsd: number) {
  const rounded = lines.map((line) => ({ ...line, usd: Math.round(line.usd) }));
  const drift = totalUsd - rounded.reduce((sum, line) => sum + line.usd, 0);
  if (drift !== 0 && rounded.length) rounded[rounded.length - 1] = { ...rounded[rounded.length - 1], usd: rounded[rounded.length - 1].usd + drift };
  return rounded;
}

export function ClaimStudio({
  t,
  locale,
  checkout,
  sessionId,
}: {
  t: Dict["fund"];
  locale: Locale;
  checkout: Checkout;
  sessionId: string;
}) {
  const [claims, setClaims] = useState<PublicClaim[]>([]);
  const [storage, setStorage] = useState<"redis" | "memory" | null>(null);
  const [mode, setMode] = useState<Mode>("idle");
  const [draft, setDraft] = useState<LonLat[]>([]);
  const [closed, setClosed] = useState(false);
  const [amount, setAmount] = useState("");
  const [name, setName] = useState("");
  const [label, setLabel] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [paid, setPaid] = useState<"claimed" | "pending" | null>(checkout === "success" ? "pending" : null);
  const drag = useRef<number | null>(null);

  const ring = closed && draft.length >= 3 ? closeRing(draft) : null;
  const parsed = ring ? parseRing(ring) : null;
  const areaM2 = parsed && typeof parsed !== "string" ? geodesicAreaM2(parsed) : 0;
  const quote = areaM2 > 0 ? quoteClaim(areaM2) : null;
  const tooSmall = Boolean(quote && areaM2 < CLAIM.minAreaM2);
  const tooLarge = areaM2 > CLAIM.maxAreaM2;
  const canPay = Boolean(quote && !tooSmall && !tooLarge && parsed && typeof parsed !== "string");

  const loadClaims = useCallback(async () => {
    try {
      const res = await fetch("/api/claims", { cache: "no-store" });
      const data = (await res.json()) as { ok?: boolean; claims?: PublicClaim[]; storage?: "redis" | "memory" };
      if (data.ok && data.claims) setClaims(data.claims);
      if (data.storage) setStorage(data.storage);
    } catch {
      /* The map still works if the claim list cannot load. */
    }
  }, []);

  useEffect(() => {
    void loadClaims();
  }, [loadClaims]);

  useEffect(() => {
    if (checkout !== "success" || !sessionId) return;
    let stop = false;
    const tick = async () => {
      try {
        const res = await fetch(`/api/checkout/status?session_id=${encodeURIComponent(sessionId)}`, { cache: "no-store" });
        const data = (await res.json()) as { status?: string };
        if (stop) return;
        if (data.status === "claimed") {
          setPaid("claimed");
          void loadClaims();
          return;
        }
      } catch {
        /* Keep polling; the webhook is the source of truth. */
      }
      if (!stop) timer = window.setTimeout(tick, 2000);
    };
    let timer = window.setTimeout(tick, 400);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [checkout, sessionId, loadClaims]);

  useEffect(() => {
    if (quote) setAmount(String(quote.totalUsd));
  }, [quote?.totalUsd]);

  const startDraw = () => {
    setDraft([]);
    setClosed(false);
    setMode("draw");
    setError(null);
  };
  const finish = () => {
    if (draft.length < 3) return setError(t.needPolygon);
    setClosed(true);
    setMode("edit");
    setError(null);
  };
  const undo = () => {
    if (closed) return;
    setDraft((d) => d.slice(0, -1));
  };
  const clear = () => {
    setDraft([]);
    setClosed(false);
    setMode("idle");
    setError(null);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && mode === "draw") {
      e.preventDefault();
      finish();
    } else if (e.key === "Escape") {
      e.preventDefault();
      clear();
    } else if ((e.key === "Backspace" || e.key === "Delete") && mode === "draw") {
      e.preventDefault();
      undo();
    }
  };

  const moveVertex = (i: number, lat: number, lon: number) => {
    setDraft((d) => d.map((p, n) => (n === i ? [lon, lat] : p)));
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canPay || !ring || sending) return;
    const offered = Number(amount);
    if (!Number.isFinite(offered) || (quote && offered < quote.totalUsd)) return setError(t.errors.amount);
    setSending(true);
    setError(null);
    const website = String(new FormData(e.currentTarget).get("website") ?? "");
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ polygon: { type: "Polygon", coordinates: [ring] }, amountUsd: offered, name, label, note, locale, website }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; error?: string };
      if (data.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      const code = data.error && data.error in t.errors ? data.error : "unavailable";
      setError(t.errors[code as keyof typeof t.errors]);
    } catch {
      setError(t.errors.network);
    } finally {
      setSending(false);
    }
  };

  const claimedLatLng = useMemo(() => claims.map((c) => ({ ...c, positions: toLatLng(c.ring) })), [claims]);
  const issue = parsed && typeof parsed === "string" ? parsed : tooLarge ? "large" : tooSmall ? "small" : null;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(20rem,0.8fr)] lg:items-start">
      <div>
        {checkout === "success" && (
          <p className="mb-5 border-signal border-s-4 py-3 ps-5 text-lg" role="status">
            {paid === "claimed" ? t.successBody : t.successPending}
          </p>
        )}
        {checkout === "cancel" && (
          <p className="mb-5 border-sodium border-s-4 py-3 ps-5 text-lg" role="status">{t.cancelBody}</p>
        )}
        <div
          aria-label={t.mapLabel}
          className="claim-map relative overflow-hidden border bg-ink outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onKeyDown={onKey}
          role="application"
          tabIndex={0}
        >
          <MapContainer center={[25, 8]} className="h-[min(70svh,36rem)] w-full" scrollWheelZoom zoom={4} zoomControl>
            <TileLayer attribution={ATTR} maxZoom={19} url={OSM} />
            <ClickDraw active={mode === "draw"} onAdd={(p) => setDraft((d) => [...d, p])} />
            {claimedLatLng.map((c) => (
              <Polygon key={c.id} pathOptions={{ color: "#52c39c", fillColor: "#52c39c", fillOpacity: 0.28, weight: 2 }} positions={c.positions} />
            ))}
            {draft.length >= 2 && !closed && <Polyline pathOptions={{ color: "#f2a541", weight: 2 }} positions={toLatLng(draft)} />}
            {closed && ring && <Polygon pathOptions={{ color: "#f2a541", fillColor: "#f2a541", fillOpacity: 0.28, weight: 2 }} positions={toLatLng(ring)} />}
            {draft.map((p, i) => (
              <CircleMarker
                center={[p[1], p[0]]}
                eventHandlers={{
                  mousedown: () => {
                    if (mode === "edit") drag.current = i;
                  },
                  mouseup: () => {
                    drag.current = null;
                  },
                }}
                key={`${p[0]}-${p[1]}-${i}`}
                pathOptions={{ color: "#0a1012", fillColor: "#f2a541", fillOpacity: 1, weight: 2 }}
                radius={mode === "edit" ? 8 : 5}
              />
            ))}
            {mode === "edit" && <VertexDrag indexRef={drag} onMove={moveVertex} />}
            <FitClaim ring={checkout === "success" ? claims.at(-1)?.ring ?? null : null} />
          </MapContainer>
        </div>
        <p className="mt-2 text-muted-foreground text-sm">{t.osm}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className={button({ size: "sm" })} onClick={startDraw} type="button">{draft.length ? t.redraw : t.draw}</button>
          <button className={button({ variant: "outline", size: "sm" })} disabled={mode !== "draw" || draft.length < 3} onClick={finish} type="button">{t.finish}</button>
          <button className={button({ variant: "outline", size: "sm" })} disabled={mode !== "draw" || draft.length === 0} onClick={undo} type="button">{t.undo}</button>
          <button className={button({ variant: "outline", size: "sm" })} disabled={!closed} onClick={() => setMode("edit")} type="button">{t.edit}</button>
          <button className={button({ variant: "ghost", size: "sm" })} disabled={draft.length === 0} onClick={clear} type="button">{t.clear}</button>
        </div>
        <p className="mt-3 min-h-[1.6em] text-muted-foreground">{mode === "draw" ? t.drawing : mode === "edit" ? t.editing : t.idle}</p>
        {storage === "memory" && <p className="mt-2 text-muted-foreground text-sm">{t.memory}</p>}
      </div>

      <div>
        <dl className="divide-y border-y [&>div]:flex [&>div]:items-baseline [&>div]:justify-between [&>div]:gap-4 [&>div]:py-2.5 [&_dd]:text-end [&_dd]:font-semibold [&_dt]:text-muted-foreground">
          <div><dt>{t.area}</dt><dd className="tabular-nums" dir="ltr">{areaM2 ? formatArea(locale, areaM2, t) : "—"}</dd></div>
          <div><dt>{t.estimate}</dt><dd className="text-sodium tabular-nums" dir="ltr">{quote && !tooLarge ? money(locale, quote.totalUsd) : "—"}</dd></div>
        </dl>
        {quote && !tooLarge && (
          <div className="mt-6">
            <h2 className="heading text-xl">{t.breakdown}</h2>
            <ul className="mt-3 divide-y border-y">
              {displayLines(quote.lines, quote.totalUsd).map((line) => (
                <li className="flex justify-between gap-4 py-2" key={line.id}>
                  <span className="text-muted-foreground">{t.lines[line.id]}</span>
                  <span className="tabular-nums" dir="ltr">{money(locale, line.usd)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-muted-foreground text-sm">{t.pessimistic}</p>
          </div>
        )}
        {quote?.warnLarge && !tooLarge && <p className="mt-4 text-sodium">{t.warnLarge}</p>}
        {issue && <p className="mt-4 text-brake" role="alert">{issue === "large" ? t.blockedLarge : issue === "small" ? t.tooSmall : t.errors[issue as "self"] ?? t.needPolygon}</p>}

        <form className="relative mt-8 space-y-5" noValidate onSubmit={submit}>
          <div aria-hidden="true" className="absolute size-px overflow-hidden opacity-0"><input autoComplete="off" name="website" tabIndex={-1} /></div>
          <div>
            <label className="font-semibold" htmlFor="amount">{t.amount}</label>
            <input className="field mt-2" dir="ltr" id="amount" inputMode="decimal" min={quote?.totalUsd ?? CLAIM.floorUsd} name="amount" onChange={(e) => setAmount(e.target.value)} step="1" type="number" value={amount} />
            <p className="mt-1.5 text-muted-foreground text-sm">{t.amountHint}</p>
          </div>
          <div>
            <label className="font-semibold" htmlFor="donor">{t.name} <span className="font-normal text-muted-foreground">({t.optional})</span></label>
            <input autoComplete="name" className="field mt-2" id="donor" maxLength={80} onChange={(e) => setName(e.target.value)} value={name} />
          </div>
          <div>
            <label className="font-semibold" htmlFor="label">{t.label} <span className="font-normal text-muted-foreground">({t.optional})</span></label>
            <input className="field mt-2" id="label" maxLength={80} onChange={(e) => setLabel(e.target.value)} value={label} />
          </div>
          <div>
            <label className="font-semibold" htmlFor="note">{t.note} <span className="font-normal text-muted-foreground">({t.optional})</span></label>
            <textarea className="field mt-2 min-h-24 resize-y" id="note" maxLength={400} onChange={(e) => setNote(e.target.value)} value={note} />
          </div>
          {error && <p className="border-brake border-s-2 ps-4 text-brake" role="alert">{error}</p>}
          <button className={cn(button(), "w-full")} disabled={!canPay || sending} type="submit">{sending ? t.sending : t.donate}</button>
          <p className="text-muted-foreground text-sm">{t.payNote}</p>
        </form>

        <div className="mt-10">
          <h2 className="heading text-xl">{t.listTitle}</h2>
          {claims.length === 0 ? (
            <p className="mt-3 text-muted-foreground">{t.emptyClaims}</p>
          ) : (
            <ul className="mt-3 divide-y border-y">
              {claims.map((c) => (
                <li className="py-3" key={c.id}>
                  <p className="font-semibold">{c.label || c.name || t.unnamed}</p>
                  <p className="text-muted-foreground text-sm tabular-nums" dir="ltr">{formatArea(locale, c.areaM2, t)} · {money(locale, c.amountUsd)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function VertexDrag({ indexRef, onMove }: { indexRef: React.MutableRefObject<number | null>; onMove: (i: number, lat: number, lon: number) => void }) {
  useMapEvents({
    mousemove(e) {
      if (indexRef.current === null) return;
      onMove(indexRef.current, e.latlng.lat, e.latlng.lng);
    },
    mouseup() {
      indexRef.current = null;
    },
  });
  return null;
}
