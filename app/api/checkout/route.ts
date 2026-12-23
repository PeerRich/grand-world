import { claimedRings, clientIp, newClaimId, rateLimit, savePending } from "@/lib/claims";
import { validateClaimDraft } from "@/lib/claim-validate";
import { href, isLocale } from "@/lib/i18n/config";
import { SITE_URL } from "@/lib/site";
import { integrationIdentifier, stripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";

const fail = (error: string, status: number) => Response.json({ ok: false, error }, { status });

export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > 20_000) return fail("invalid", 413);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("invalid", 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("invalid", 400);
  const input = body as Record<string, unknown>;
  if (typeof input.website === "string" && input.website.trim()) return Response.json({ ok: true });

  if (!stripe) {
    console.error("[checkout] STRIPE_SECRET_KEY is not configured");
    return fail("unavailable", 503);
  }

  try {
    if (!(await rateLimit(clientIp(req), "checkout"))) return fail("limit", 429);
  } catch (error) {
    console.error("[checkout] rate limit failed:", error instanceof Error ? error.message : "unknown error");
    return fail("unavailable", 503);
  }

  let claimed;
  try {
    claimed = await claimedRings();
  } catch (error) {
    console.error("[checkout] could not read claims:", error instanceof Error ? error.message : "unknown error");
    return fail("unavailable", 503);
  }

  const draft = validateClaimDraft(input, claimed);
  if (typeof draft === "string") return fail(draft, 400);

  const locale = typeof input.locale === "string" && isLocale(input.locale) ? input.locale : "en";
  const id = newClaimId();
  const pending = {
    id,
    ring: draft.ring,
    areaM2: draft.areaM2,
    estimateUsd: draft.quote.totalUsd,
    amountUsd: draft.amountUsd,
    amountCents: draft.amountCents,
    name: draft.name,
    label: draft.label,
    note: draft.note,
    locale,
    createdAt: new Date().toISOString(),
  };

  try {
    await savePending(pending);
  } catch (error) {
    console.error("[checkout] could not store pending claim:", error instanceof Error ? error.message : "unknown error");
    return fail("unavailable", 503);
  }

  const fund = `${SITE_URL}${href(locale, "fund")}`;
  const title = draft.label || "Grand World area";
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      submit_type: "donate",
      integration_identifier: integrationIdentifier(),
      client_reference_id: id,
      success_url: `${fund}?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${fund}?checkout=cancel`,
      metadata: { claimId: id },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: draft.amountCents,
            product_data: {
              name: `Fund ${title}`,
              description: `Pessimistic generation budget for ${Math.round(draft.areaM2).toLocaleString("en")} m². Estimate $${draft.quote.totalUsd}.`,
            },
          },
        },
      ],
    });
    if (!session.url) return fail("unavailable", 503);
    return Response.json({ ok: true, url: session.url, id, estimateUsd: draft.quote.totalUsd, areaM2: draft.areaM2 });
  } catch (error) {
    console.error("[checkout] Stripe session failed:", error instanceof Error ? error.message : "unknown error");
    return fail("unavailable", 503);
  }
}
