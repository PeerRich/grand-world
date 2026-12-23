import { PASS } from "./economy";

export const CRITICS = ["lighting", "texture", "performance", "gameplay", "ip"] as const;
export type Critic = (typeof CRITICS)[number];

/** Findings on the sample pull request. `gain` is what fixing each one is worth. */
export const FINDINGS = [
  { id: "shadow", critic: "lighting", gain: 13 },
  { id: "tiling", critic: "texture", gain: 13 },
  { id: "roughness", critic: "texture", gain: 12 },
  { id: "drawcalls", critic: "performance", gain: 27 },
  { id: "taxi", critic: "gameplay", gain: 14 },
  { id: "logo", critic: "ip", gain: 100 },
] as const satisfies readonly { id: string; critic: Critic; gain: number }[];
export type FindingId = (typeof FINDINGS)[number]["id"];

/** As the charter requires, the deductions add up to the difference from 100. */
const BASE = Object.fromEntries(CRITICS.map((c) => [c, FINDINGS.reduce((s, f) => (f.critic === c ? s - f.gain : s), 100)])) as Record<Critic, number>;

export function review(fixed: ReadonlySet<FindingId>) {
  const scores = { ...BASE };
  for (const f of FINDINGS) if (fixed.has(f.id)) scores[f.critic] += f.gain;
  const lowest = Math.min(...Object.values(scores));
  // A readable trademark is an automatic rejection whatever the other scores are.
  const verdict = !fixed.has("logo") ? "rejected" : lowest >= PASS ? "accepted" : "changes";
  return { scores, lowest, verdict } as const;
}
