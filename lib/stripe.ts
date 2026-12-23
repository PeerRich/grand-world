import "server-only";
import Stripe from "stripe";

const secret = process.env.STRIPE_SECRET_KEY;
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

/** Node SDK 23 exposes a Stripe instance; methods are called on that instance. */
export const stripe = secret ? new Stripe(secret) : null;

export const stripeWebhookSecret = webhookSecret ?? "";

export const stripeReady = () => Boolean(stripe);

export const webhookReady = () => Boolean(stripe && webhookSecret);

/** Dashboard label: prefix plus eight letters, as Checkout requires on this API version. */
export function integrationIdentifier(): string {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  let suffix = "";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  for (const b of bytes) suffix += letters[b % 26];
  return `grandworld_area_fund_${suffix}`;
}
