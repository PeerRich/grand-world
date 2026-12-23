import { claimBySession, fulfillClaim, readPending } from "@/lib/claims";
import { stripe, stripeWebhookSecret, webhookReady } from "@/lib/stripe";

export const dynamic = "force-dynamic";

async function fulfillSession(sessionId: string) {
  if (!stripe) return;
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status === "unpaid") return;
  if (await claimBySession(sessionId)) return;
  const claimId = session.metadata?.claimId ?? session.client_reference_id ?? "";
  if (!claimId) {
    console.error("[stripe] checkout session missing claim id");
    return;
  }
  const pending = await readPending(claimId);
  if (!pending) {
    console.error("[stripe] pending claim missing for paid session");
    return;
  }
  const paidCents = session.amount_total ?? 0;
  if (paidCents < pending.amountCents) {
    console.error("[stripe] paid amount is below the stored claim amount");
    return;
  }
  await fulfillClaim(sessionId, pending);
}

export async function POST(req: Request) {
  if (!webhookReady() || !stripe) {
    console.error("[stripe] webhook secret or secret key is not configured");
    return Response.json({ ok: false, error: "unavailable" }, { status: 503 });
  }
  const payload = await req.text();
  const signature = req.headers.get("stripe-signature");
  if (!signature) return Response.json({ ok: false, error: "invalid" }, { status: 400 });

  let event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature, stripeWebhookSecret);
  } catch (error) {
    console.error("[stripe] signature verification failed:", error instanceof Error ? error.message : "unknown error");
    return Response.json({ ok: false, error: "invalid" }, { status: 400 });
  }

  try {
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object;
      await fulfillSession(session.id);
    }
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[stripe] fulfillment failed:", error instanceof Error ? error.message : "unknown error");
    return Response.json({ ok: false, error: "unavailable" }, { status: 503 });
  }
}
