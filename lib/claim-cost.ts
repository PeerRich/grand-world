/**
 * Pessimistic budget for generating one claimed polygon end to end.
 *
 * Real-world sector generation is not running yet. These rates assume the
 * expensive path: dense urban reconstruction, several failed agent passes,
 * and pipeline overhead. The live total is rounded up to the next dollar.
 */

export const CLAIM = {
  currency: "usd",
  /** Smallest polygon we will price. Below this a claim cannot hold a street. */
  minAreaM2: 2_500,
  /** Soft warning: cost grows quickly past a square kilometre. */
  warnAreaM2: 1_000_000,
  /** Hard cap. A continent-sized drawing is refused. */
  maxAreaM2: 25_000_000,
  maxVertices: 80,
  /** Nobody is charged less than this, even for a tiny valid polygon. */
  floorUsd: 500,
  /** Fixed pipeline spin-up, ingest and QA harness. */
  setupUsd: 900,
  terrainPerM2: 0.012,
  urbanPerM2: 0.048,
  materialsPerM2: 0.06,
  /** Extra passes for rejected geometry, materials and council failures. */
  retryFactor: 2.4,
  /** Hosting, queues, storage and reprocessing. */
  overheadFactor: 1.35,
  /** A single Checkout Session cannot exceed this. */
  maxUsd: 2_000_000,
} as const;

export type CostLine = {
  id: "setup" | "terrain" | "urban" | "materials" | "retries" | "overhead" | "floor";
  usd: number;
};

export type ClaimQuote = {
  areaM2: number;
  warnLarge: boolean;
  lines: CostLine[];
  subtotalUsd: number;
  totalUsd: number;
  totalCents: number;
};

const roundUpUsd = (n: number) => Math.ceil(n - 1e-9);

export function quoteClaim(areaM2: number): ClaimQuote {
  const terrain = areaM2 * CLAIM.terrainPerM2;
  const urban = areaM2 * CLAIM.urbanPerM2;
  const materials = areaM2 * CLAIM.materialsPerM2;
  const generation = terrain + urban + materials;
  const retries = generation * (CLAIM.retryFactor - 1);
  const afterRetries = generation * CLAIM.retryFactor;
  const overhead = afterRetries * (CLAIM.overheadFactor - 1);
  const setup = CLAIM.setupUsd;
  const raw = setup + afterRetries * CLAIM.overheadFactor;
  const floored = Math.max(CLAIM.floorUsd, raw);
  const floorLift = floored - raw;
  const totalUsd = roundUpUsd(floored);
  const lines: CostLine[] = [
    { id: "setup", usd: setup },
    { id: "terrain", usd: terrain },
    { id: "urban", usd: urban },
    { id: "materials", usd: materials },
    { id: "retries", usd: retries },
    { id: "overhead", usd: overhead },
  ];
  if (floorLift > 0.005) lines.push({ id: "floor", usd: floorLift });
  return {
    areaM2,
    warnLarge: areaM2 > CLAIM.warnAreaM2,
    lines,
    subtotalUsd: raw,
    totalUsd,
    totalCents: totalUsd * 100,
  };
}

export const usdToCents = (usd: number) => Math.round(usd * 100);
