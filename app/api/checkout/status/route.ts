import { claimBySession, publicClaim, readPending } from "@/lib/claims";
import { stripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sessionId = new URL(req.url).searchParams.get("session_id") ?? "";
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return Response.json({ ok: false, error: "invalid" }, { status: 400 });

  const recorded = await claimBySession(sessionId);
  if (recorded) return Response.json({ ok: true, status: "claimed", claim: publicClaim(recorded) }, { headers: { "Cache-Control": "no-store" } });

  if (!stripe) return Response.json({ ok: true, status: "pending" }, { headers: { "Cache-Control": "no-store" } });

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const claimId = session.metadata?.claimId ?? session.client_reference_id ?? "";
    const pending = claimId ? await readPending(claimId) : null;
    if (session.payment_status === "unpaid") {
      return Response.json({ ok: true, status: "unpaid", pending: pending ? { id: pending.id, label: pending.label } : null }, { headers: { "Cache-Control": "no-store" } });
    }
    return Response.json({ ok: true, status: "pending", pending: pending ? { id: pending.id, label: pending.label } : null }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[checkout] could not read session:", error instanceof Error ? error.message : "unknown error");
    return Response.json({ ok: false, error: "unavailable" }, { status: 503 });
  }
}
