/** Credit rules. AGENTS.md documents the same numbers; tests keep them in step. */
export const RATES = {
  /** Credits for one newly modeled sector at quality 100 and bounty 1. */
  new: 1000,
  /** Improving a sector somebody already modeled pays slightly less. */
  improve: 800,
  /** Credits per validated GPU-hour lent to other contributors. */
  compute: 10,
} as const;

export const PASS = 90;
/** Replacing more than this share of a held sector opens a turf war. */
export const TURF_WAR_SHARE = 20;

export type Work = keyof typeof RATES;

/**
 * @param amount sectors for `new` and `improve`, GPU-hours for `compute`
 * @param quality council score, 0–100; work below PASS never merges and pays 0
 */
export function credits(work: Work, amount: number, quality: number, bounty: number): number {
  if (work === "compute") return Math.round(RATES.compute * amount);
  if (quality < PASS) return 0;
  return Math.round(RATES[work] * amount * (quality / 100) * bounty);
}
