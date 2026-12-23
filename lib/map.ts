import map from "./data/map.json";
import source from "@/world/territories.json";
import type { Faction } from "./site";

export type Territory = {
  id: string;
  modeled: number;
  contributors: number;
  faction: Faction | null;
  challenger?: Faction;
  status: "held" | "contested" | "open";
  bounty: number;
  cx: number;
  cy: number;
  /** Nearest the centre first; the first `lit` of them are modeled. */
  cells: [number, number][];
  lit: number;
};

const geo = map.territories as unknown as Record<string, { cx: number; cy: number; cells: [number, number][] }>;

export const MAP = { cols: map.cols, rows: map.rows, fog: map.fog };
export const COLORS = Object.fromEntries(Object.entries(source.factions).map(([k, v]) => [k, v.color])) as Record<Faction, string>;
export const UNCLAIMED = "#dfe6e2";
export const TERRITORIES: Territory[] = source.territories.map((t) => {
  const g = geo[t.id];
  return { ...(t as Omit<Territory, "cx" | "cy" | "cells" | "lit">), ...g, lit: Math.max(1, Math.round((g.cells.length * t.modeled) / 100)) };
});

export function cellFill(t: Territory, n: number): string {
  if (n >= t.lit) return "none";
  const own = t.faction ? COLORS[t.faction] : UNCLAIMED;
  // Contested ground alternates between the holder and the challenger.
  const [x, y] = t.cells[n];
  return t.challenger && (x + y) % 2 ? COLORS[t.challenger] : own;
}
