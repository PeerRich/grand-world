import { CLAIM, quoteClaim, usdToCents, type ClaimQuote } from "./claim-cost";
import { ringsOverlap, validateClaimRing, type PolygonIssue, type Ring } from "./geo";

export type ClaimInputIssue = PolygonIssue | "amount" | "overlap" | "label" | "name" | "note";

export type ClaimDraft = {
  ring: Ring;
  areaM2: number;
  quote: ClaimQuote;
  amountUsd: number;
  amountCents: number;
  name: string;
  label: string;
  note: string;
};

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

const asUsd = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim()) {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
};

/** Recompute area and the pessimistic floor on the server. Client totals are ignored. */
export function validateClaimDraft(
  body: Record<string, unknown>,
  claimed: Ring[],
): ClaimDraft | ClaimInputIssue {
  const checked = validateClaimRing(body.polygon ?? body.ring, CLAIM.minAreaM2, CLAIM.maxAreaM2);
  if (typeof checked === "string") return checked;
  if (claimed.some((ring) => ringsOverlap(checked.ring, ring))) return "overlap";

  const quote = quoteClaim(checked.areaM2);
  const offered = asUsd(body.amountUsd ?? body.amount);
  const amountUsd = offered === null ? quote.totalUsd : offered;
  if (amountUsd + 1e-9 < quote.totalUsd) return "amount";
  if (amountUsd > CLAIM.maxUsd) return "amount";
  const amountCents = usdToCents(amountUsd);
  if (amountCents < quote.totalCents) return "amount";

  const name = text(body.name, 80);
  const label = text(body.label, 80);
  const note = text(body.note, 400);
  if (typeof body.name === "string" && body.name.trim().length > 80) return "name";
  if (typeof body.label === "string" && body.label.trim().length > 80) return "label";
  if (typeof body.note === "string" && body.note.trim().length > 400) return "note";

  return { ring: checked.ring, areaM2: checked.areaM2, quote, amountUsd: amountCents / 100, amountCents, name, label, note };
}
