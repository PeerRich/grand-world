/**
 * Rasterises Natural Earth land into survey cells and assigns the cells nearest
 * each territory in world/territories.json. Run `bun run map` after editing it.
 */
import { geoContains, geoNaturalEarth1 } from "d3-geo";
import { feature } from "topojson-client";
import land110 from "world-atlas/land-110m.json";
import data from "../world/territories.json";

const COLS = 150;
const ROWS = 68;
const land = feature(land110 as never, (land110 as never as { objects: { land: never } }).objects.land) as never;
const projection = geoNaturalEarth1().scale(29.2).translate([COLS / 2 - 3, 39.2]);

const cells: [number, number][] = [];
for (let y = 0; y < ROWS; y++) {
  for (let x = 0; x < COLS; x++) {
    const point = projection.invert!([x + 0.5, y + 0.5]);
    if (!point || Math.abs(point[0]) > 180 || point[1] < -57 || point[1] > 84) continue;
    if (geoContains(land, point)) cells.push([x, y]);
  }
}

const taken = new Set<string>();
const territories = Object.fromEntries(
  data.territories.map((t) => {
    const [cx, cy] = projection([t.lon, t.lat])!;
    const own = cells
      .filter((c) => !taken.has(c.join()))
      .map((c) => ({ c, d: Math.hypot(c[0] + 0.5 - cx, c[1] + 0.5 - cy) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, t.size)
      .filter((e) => e.d < 5)
      .map((e) => e.c);
    own.forEach((c) => taken.add(c.join()));
    return [t.id, { cx: +cx.toFixed(2), cy: +cy.toFixed(2), cells: own }];
  }),
);

/** Three fog densities, as horizontal runs to keep the path data small. */
const tone = (x: number, y: number) => {
  const n = Math.sin(x * 0.31 + y * 0.17) + Math.sin(y * 0.43 - x * 0.11) + Math.sin(x * 1.7 + y * 2.3) * 0.5;
  return n > 0.7 ? 2 : n > -0.5 ? 1 : 0;
};
const fog = ["", "", ""];
for (let y = 0; y < ROWS; y++) {
  const row = cells.filter((c) => c[1] === y && !taken.has(c.join())).map((c) => c[0]);
  for (let i = 0; i < row.length; ) {
    const t = tone(row[i], y);
    let n = 1;
    while (row[i + n] === row[i] + n && tone(row[i + n], y) === t) n++;
    fog[t] += `M${row[i]} ${y}h${n}v1h-${n}z`;
    i += n;
  }
}

await Bun.write("lib/data/map.json", JSON.stringify({ cols: COLS, rows: ROWS, land: cells.length, fog, territories }));
console.log(`${cells.length} land cells, ${taken.size} in ${data.territories.length} territories`);
