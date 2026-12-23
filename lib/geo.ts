import { geoArea } from "d3-geo";

/** IUGG mean Earth radius, in metres. */
export const EARTH_RADIUS_M = 6_371_008.8;

/** GeoJSON position: [longitude, latitude] in degrees. */
export type LonLat = [number, number];
export type Ring = LonLat[];

export type PolygonIssue =
  | "shape"
  | "vertices"
  | "range"
  | "closed"
  | "self"
  | "small"
  | "large";

const MAX_VERTICES = 80;
const MIN_VERTICES = 3;

const isFiniteNumber = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

export const closeRing = (ring: Ring): Ring => {
  if (ring.length === 0) return ring;
  const first = ring[0];
  const last = ring[ring.length - 1];
  return first[0] === last[0] && first[1] === last[1] ? ring : [...ring, [first[0], first[1]]];
};

export const openRing = (ring: Ring): Ring => {
  if (ring.length < 2) return ring;
  const first = ring[0];
  const last = ring[ring.length - 1];
  return first[0] === last[0] && first[1] === last[1] ? ring.slice(0, -1) : ring;
};

const SPHERE_STERADIANS = 4 * Math.PI;

/** Spherical polygon area. geoArea returns steradians; multiply by R² for m². */
export function geodesicAreaM2(ring: Ring): number {
  const closed = closeRing(ring);
  if (closed.length < 4) return 0;
  // d3-geo follows ring winding. A clockwise GeoJSON ring reports the
  // complementary cap, so keep the smaller of the two spherical areas.
  const raw = Math.abs(geoArea({ type: "Polygon", coordinates: [closed] }));
  const steradians = raw > SPHERE_STERADIANS / 2 ? SPHERE_STERADIANS - raw : raw;
  return steradians * EARTH_RADIUS_M * EARTH_RADIUS_M;
}

const orient = (a: LonLat, b: LonLat, c: LonLat) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

const onSegment = (a: LonLat, b: LonLat, p: LonLat) =>
  Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]);

/** True when two closed segments share any point, including a touch. */
export function segmentsIntersect(a: LonLat, b: LonLat, c: LonLat, d: LonLat): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 === 0 && onSegment(a, b, c)) return true;
  if (o2 === 0 && onSegment(a, b, d)) return true;
  if (o3 === 0 && onSegment(c, d, a)) return true;
  if (o4 === 0 && onSegment(c, d, b)) return true;
  return o1 * o2 < 0 && o3 * o4 < 0;
}

export function ringSelfIntersects(ring: Ring): boolean {
  const pts = openRing(ring);
  const n = pts.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(i - j) % n <= 1 || (i === 0 && j === n - 1)) continue;
      const c = pts[j];
      const d = pts[(j + 1) % n];
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

export function pointInRing(point: LonLat, ring: Ring): boolean {
  const pts = openRing(ring);
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    const crosses = yi > point[1] !== yj > point[1] && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

/** True when two simple rings share interior area or a boundary point. */
export function ringsOverlap(a: Ring, b: Ring): boolean {
  const ra = openRing(a);
  const rb = openRing(b);
  if (ra.length < 3 || rb.length < 3) return false;
  if (ra.some((p) => pointInRing(p, rb)) || rb.some((p) => pointInRing(p, ra))) return true;
  for (let i = 0; i < ra.length; i++) {
    const a0 = ra[i];
    const a1 = ra[(i + 1) % ra.length];
    for (let j = 0; j < rb.length; j++) {
      if (segmentsIntersect(a0, a1, rb[j], rb[(j + 1) % rb.length])) return true;
    }
  }
  return false;
}

function parsePosition(v: unknown): LonLat | null {
  if (!Array.isArray(v) || v.length < 2) return null;
  const lon = v[0];
  const lat = v[1];
  if (!isFiniteNumber(lon) || !isFiniteNumber(lat)) return null;
  return [lon, lat];
}

/**
 * Accept a GeoJSON Polygon or a bare ring. Coordinates stay [lon, lat]
 * so the same shape can be stored, estimated and drawn.
 */
export function parseRing(input: unknown): Ring | PolygonIssue {
  let raw: unknown = input;
  if (input && typeof input === "object" && !Array.isArray(input)) {
    const obj = input as Record<string, unknown>;
    if (obj.type === "Polygon" && Array.isArray(obj.coordinates)) raw = obj.coordinates[0];
    else if (Array.isArray(obj.ring)) raw = obj.ring;
  }
  if (!Array.isArray(raw)) return "shape";
  const ring: Ring = [];
  for (const item of raw) {
    const pos = parsePosition(item);
    if (!pos) return "shape";
    const [lon, lat] = pos;
    if (lon < -180 || lon > 180 || lat < -90 || lat > 90) return "range";
    ring.push(pos);
  }
  const open = openRing(ring);
  if (open.length < MIN_VERTICES) return "vertices";
  if (open.length > MAX_VERTICES) return "vertices";
  // Distinct corners: a collapsed triangle is not a claim.
  const unique = new Set(open.map(([lon, lat]) => `${lon.toFixed(7)},${lat.toFixed(7)}`));
  if (unique.size < MIN_VERTICES) return "vertices";
  if (ringSelfIntersects(open)) return "self";
  return closeRing(open);
}

export function validateClaimRing(input: unknown, minAreaM2: number, maxAreaM2: number): { ring: Ring; areaM2: number } | PolygonIssue {
  const parsed = parseRing(input);
  if (typeof parsed === "string") return parsed;
  const areaM2 = geodesicAreaM2(parsed);
  if (!(areaM2 > 0) || areaM2 < minAreaM2) return "small";
  if (areaM2 > maxAreaM2) return "large";
  return { ring: parsed, areaM2 };
}
