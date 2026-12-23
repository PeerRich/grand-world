import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { FINDINGS, review } from "../lib/council";
import { credits, PASS, RATES, TURF_WAR_SHARE } from "../lib/economy";
import { BLOCK, blockAt, collide, insideBuilding } from "../lib/game/city";
import { ar } from "../lib/i18n/ar";
import { en } from "../lib/i18n/en";
import { es } from "../lib/i18n/es";
import { hi } from "../lib/i18n/hi";
import { href } from "../lib/i18n/config";
import { zh } from "../lib/i18n/zh";
import { TERRITORIES } from "../lib/map";

describe("credits", () => {
  test("improving pays slightly less than new territory", () => {
    expect(credits("improve", 1, 100, 1)).toBeLessThan(credits("new", 1, 100, 1));
    expect(credits("new", 3, 94, 1.5)).toBe(4230);
  });
  test("work below the pass mark pays nothing", () => {
    expect(credits("new", 5, PASS - 1, 2)).toBe(0);
    expect(credits("new", 5, PASS, 1)).toBeGreaterThan(0);
  });
  test("compute ignores score and bounty", () => expect(credits("compute", 12, 0, 2)).toBe(120));
  test("AGENTS.md states the same numbers as the code", () => {
    const doc = readFileSync("AGENTS.md", "utf8");
    for (const n of [RATES.new.toLocaleString("en"), String(RATES.improve), `${RATES.compute} credits`, `${TURF_WAR_SHARE}%`, `${PASS} or higher`]) expect(doc).toContain(n);
  });
});

describe("council", () => {
  test("a trademark rejects whatever else is fixed", () => {
    expect(review(new Set(FINDINGS.map((f) => f.id).filter((id) => id !== "logo"))).verdict).toBe("rejected");
  });
  test("fixing everything passes and one open finding does not", () => {
    const all = FINDINGS.map((f) => f.id);
    expect(review(new Set(all)).verdict).toBe("accepted");
    for (const id of all.filter((x) => x !== "logo")) expect(review(new Set(all.filter((x) => x !== id))).verdict).toBe("changes");
    expect(Math.max(...Object.values(review(new Set(all)).scores))).toBeLessThanOrEqual(100);
  });
});

describe("translations", () => {
  const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  const walk = (a: unknown, b: unknown, path: string) => {
    if (typeof a === "string") {
      expect(typeof b, path).toBe("string");
      expect((b as string).trim().length, path).toBeGreaterThan(0);
      expect(slots(b as string), path).toBe(slots(a));
      return;
    }
    expect(Object.keys(b as object), path).toEqual(Object.keys(a as object));
    for (const k of Object.keys(a as object)) walk((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`);
  };
  for (const [name, dict] of Object.entries({ zh, hi, es, ar })) test(`${name} has every string and slot`, () => walk(en, dict, name));
  test("English has no prefix", () => {
    expect(href("en", "home")).toBe("/");
    expect(href("ar", "home")).toBe("/ar");
    expect(href("zh", "world")).toBe("/zh/world");
  });
});

describe("world", () => {
  test("every territory has cells and a coherent status", () => {
    for (const t of TERRITORIES) {
      expect(t.cells.length, t.id).toBeGreaterThan(4);
      expect(t.lit).toBeLessThanOrEqual(t.cells.length);
      expect(Boolean(t.challenger), t.id).toBe(t.status === "contested");
      expect(t.faction === null, t.id).toBe(t.status === "open");
      expect(t.bounty).toBeGreaterThanOrEqual(1);
      expect(t.bounty).toBeLessThanOrEqual(2);
      expect(en.world.places).toHaveProperty(t.id);
    }
  });
  test("streets are clear of buildings and collisions push out", () => {
    for (let i = -6; i < 6; i++)
      for (let j = -6; j < 6; j++) {
        expect(insideBuilding(i * BLOCK, j * BLOCK + 48)).toBe(false);
        for (const s of blockAt(i, j).solids) {
          // Drive into the building from the street side it is closest to.
          if (Math.abs(s.z0 - j * BLOCK - 11) > 2) continue;
          const p = { x: (s.x0 + s.x1) / 2, z: s.z0 + 0.5 };
          const hit = collide(p, 1);
          expect(hit?.nz).toBe(-1);
          expect(p.z).toBeCloseTo(s.z0 - 1, 5);
          expect(insideBuilding(p.x, p.z, 0)).toBe(false);
        }
      }
  });
});
