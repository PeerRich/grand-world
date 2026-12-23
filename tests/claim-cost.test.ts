import { describe, expect, test } from "bun:test";
import { CLAIM, quoteClaim } from "../lib/claim-cost";
import { validateClaimDraft } from "../lib/claim-validate";
import { geodesicAreaM2 } from "../lib/geo";

const lisbonBlock = {
  type: "Polygon",
  coordinates: [[
    [-9.142, 38.711],
    [-9.141, 38.711],
    [-9.141, 38.712],
    [-9.142, 38.712],
    [-9.142, 38.711],
  ]],
};

describe("pessimistic quote", () => {
  test("larger areas cost more and the floor lifts a tiny claim", () => {
    const small = quoteClaim(CLAIM.minAreaM2);
    const sector = quoteClaim(62_500);
    expect(sector.totalUsd).toBeGreaterThan(small.totalUsd);
    expect(small.totalUsd).toBeGreaterThanOrEqual(CLAIM.floorUsd);
    expect(small.totalCents).toBe(small.totalUsd * 100);
  });

  test("the breakdown includes retries, overhead and a pessimistic urban rate", () => {
    const q = quoteClaim(62_500);
    const ids = q.lines.map((l) => l.id);
    expect(ids).toContain("urban");
    expect(ids).toContain("retries");
    expect(ids).toContain("overhead");
    expect(ids).toContain("materials");
    expect(ids).toContain("terrain");
    const urban = q.lines.find((l) => l.id === "urban")!;
    expect(urban.usd).toBeCloseTo(62_500 * CLAIM.urbanPerM2, 6);
    expect(q.totalUsd).toBeGreaterThan(q.subtotalUsd - 1);
  });

  test("one 250 m sector is priced in the tens of thousands, not pocket change", () => {
    expect(quoteClaim(62_500).totalUsd).toBeGreaterThan(10_000);
  });

  test("areas above 1 km² raise the large-area warning", () => {
    expect(quoteClaim(CLAIM.warnAreaM2 + 1).warnLarge).toBe(true);
    expect(quoteClaim(CLAIM.warnAreaM2 - 1).warnLarge).toBe(false);
  });
});

describe("server-side claim validation", () => {
  test("recomputes area from the polygon and ignores a cheap client total", () => {
    const area = geodesicAreaM2(lisbonBlock.coordinates[0] as [number, number][]);
    const quote = quoteClaim(area);
    const cheap = validateClaimDraft({ polygon: lisbonBlock, amountUsd: 1 }, []);
    expect(cheap).toBe("amount");
    const ok = validateClaimDraft({ polygon: lisbonBlock, amountUsd: quote.totalUsd, label: "Alfama" }, []);
    expect(typeof ok).toBe("object");
    if (typeof ok !== "string") {
      expect(ok.areaM2).toBeCloseTo(area, 4);
      expect(ok.quote.totalUsd).toBe(quote.totalUsd);
      expect(ok.amountCents).toBe(quote.totalCents);
    }
  });

  test("refuses overlap, a continent and a self-intersecting ring", () => {
    const claimed = [lisbonBlock.coordinates[0] as [number, number][]];
    expect(validateClaimDraft({ polygon: lisbonBlock, amountUsd: 1_000_000 }, claimed)).toBe("overlap");
    expect(validateClaimDraft({ polygon: { type: "Polygon", coordinates: [[[-10, 35], [-2, 35], [-2, 43], [-10, 43], [-10, 35]]] }, amountUsd: 1_000_000 }, [])).toBe("large");
    expect(validateClaimDraft({ ring: [[0, 0], [1, 0], [0, 1], [1, 1]], amountUsd: 1_000_000 }, [])).toBe("self");
  });
});
