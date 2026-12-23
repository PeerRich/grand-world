import { describe, expect, test } from "bun:test";
import { geodesicAreaM2, parseRing, ringsOverlap, ringSelfIntersects, validateClaimRing } from "../lib/geo";
import { CLAIM } from "../lib/claim-cost";

const square = (lon: number, lat: number, d: number) =>
  [
    [lon, lat],
    [lon + d, lat],
    [lon + d, lat + d],
    [lon, lat + d],
    [lon, lat],
  ] as [number, number][];

describe("geodesic area", () => {
  test("a 0.001° square at the equator is about 12,392 m²", () => {
    const area = geodesicAreaM2(square(0, 0, 0.001));
    // 0.001° of latitude is ~110.57 m; of longitude at the equator ~111.32 m.
    expect(area).toBeGreaterThan(12_200);
    expect(area).toBeLessThan(12_500);
  });

  test("winding order does not change the area", () => {
    const ring = square(-9.14, 38.72, 0.002);
    const reversed = [...ring].reverse() as typeof ring;
    expect(geodesicAreaM2(ring)).toBeCloseTo(geodesicAreaM2(reversed), 1);
  });

  test("doubling both sides roughly quadruples the area", () => {
    const small = geodesicAreaM2(square(10, 20, 0.001));
    const large = geodesicAreaM2(square(10, 20, 0.002));
    expect(large / small).toBeGreaterThan(3.9);
    expect(large / small).toBeLessThan(4.1);
  });
});

describe("polygon validation", () => {
  test("rejects a bow-tie and a two-point line", () => {
    expect(ringSelfIntersects([[0, 0], [1, 1], [0, 1], [1, 0]])).toBe(true);
    expect(parseRing([[0, 0], [1, 1]])).toBe("vertices");
    expect(parseRing([[0, 0], [1, 0], [0, 1], [1, 1]])).toBe("self");
  });

  test("accepts a closed GeoJSON polygon and measures it", () => {
    const ring = square(-9.142, 38.711, 0.001);
    const parsed = parseRing({ type: "Polygon", coordinates: [ring] });
    expect(parsed).not.toBeString();
    const checked = validateClaimRing(ring, CLAIM.minAreaM2, CLAIM.maxAreaM2);
    expect(typeof checked).toBe("object");
    if (typeof checked !== "string") expect(checked.areaM2).toBeGreaterThan(CLAIM.minAreaM2);
  });

  test("a continent-scale drawing is refused", () => {
    const huge = square(-10, 35, 8);
    expect(validateClaimRing(huge, CLAIM.minAreaM2, CLAIM.maxAreaM2)).toBe("large");
  });

  test("overlapping claims are detected", () => {
    expect(ringsOverlap(square(0, 0, 0.01), square(0.005, 0.005, 0.01))).toBe(true);
    expect(ringsOverlap(square(0, 0, 0.01), square(1, 1, 0.01))).toBe(false);
  });
});
