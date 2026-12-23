import { cellFill, COLORS, MAP, UNCLAIMED, type Territory } from "@/lib/map";

/** Unmodeled land. The grid is drawn over merged runs so the paths stay small. */
export function Fog({ id }: { id: string }) {
  return (
    <>
      <defs>
        <pattern height="1" id={id} patternUnits="userSpaceOnUse" width="1"><path d="M0 0H1M0 0V1" stroke="var(--map-bg, var(--ink))" strokeWidth=".26" /></pattern>
      </defs>
      {MAP.fog.map((d, n) => <path d={d} fill={`var(--fog-${n + 1})`} key={n} />)}
      <rect fill={`url(#${id})`} height={MAP.rows} width={MAP.cols} />
    </>
  );
}

export function Cells({ t }: { t: Territory }) {
  const color = t.faction ? COLORS[t.faction] : UNCLAIMED;
  return t.cells.map(([x, y], n) =>
    n < t.lit ? (
      <rect fill={cellFill(t, n)} height=".84" key={n} width=".84" x={x + 0.13} y={y + 0.13} />
    ) : (
      <rect fill={color} fillOpacity=".13" height=".7" key={n} stroke={color} strokeOpacity=".55" strokeWidth=".1" width=".7" x={x + 0.2} y={y + 0.2} />
    ),
  );
}
