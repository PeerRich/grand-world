import { beforeEach, expect, mock, test } from "bun:test";
import { quoteClaim } from "../lib/claim-cost";
import { geodesicAreaM2 } from "../lib/geo";

const sessions = new Map<string, Record<string, unknown>>();
let lastCreate: Record<string, unknown> | null = null;

process.env.STRIPE_SECRET_KEY = "sk_test_claim";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_claim_test";
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;

mock.module("server-only", () => ({}));
mock.module("stripe", () => ({
  default: class {
    checkout = {
      sessions: {
        create: async (params: Record<string, unknown>) => {
          lastCreate = params;
          const id = "cs_test_claim_1";
          sessions.set(id, { id, payment_status: "unpaid", amount_total: (params.line_items as { price_data: { unit_amount: number } }[])[0].price_data.unit_amount, metadata: params.metadata, client_reference_id: params.client_reference_id });
          return { id, url: "https://checkout.stripe.test/c/pay/cs_test_claim_1" };
        },
        retrieve: async (id: string) => sessions.get(id) ?? null,
      },
    };
    webhooks = {
      constructEvent: (payload: string, signature: string) => {
        if (signature !== "sig_ok") throw new Error("bad signature");
        return JSON.parse(payload) as { type: string; data: { object: { id: string } } };
      },
    };
  },
}));

const checkout = await import("../app/api/checkout/route");
const webhook = await import("../app/api/stripe/webhook/route");
const claims = await import("../app/api/claims/route");
const status = await import("../app/api/checkout/status/route");
const store = await import("../lib/claims");

const polygon = {
  type: "Polygon",
  coordinates: [[
    [-9.142, 38.711],
    [-9.1412, 38.711],
    [-9.1412, 38.7118],
    [-9.142, 38.7118],
    [-9.142, 38.711],
  ]],
};

const post = (body: unknown, ip = "203.0.113.10") =>
  checkout.POST(new Request("http://test/api/checkout", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) }));

beforeEach(() => {
  sessions.clear();
  lastCreate = null;
  const g = globalThis as typeof globalThis & { __gwClaimMemory?: unknown };
  g.__gwClaimMemory = undefined;
});

test("checkout recomputes the pessimistic minimum and opens a Stripe session", async () => {
  const area = geodesicAreaM2(polygon.coordinates[0] as [number, number][]);
  const quote = quoteClaim(area);
  const under = await post({ polygon, amountUsd: quote.totalUsd - 1 });
  expect(under.status).toBe(400);
  expect(await under.json()).toEqual({ ok: false, error: "amount" });

  const res = await post({ polygon, amountUsd: quote.totalUsd + 25, label: "Alfama steps", locale: "en" });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { ok: boolean; url: string; estimateUsd: number };
  expect(body.ok).toBe(true);
  expect(body.url).toContain("checkout.stripe.test");
  expect(body.estimateUsd).toBe(quote.totalUsd);
  expect(lastCreate).toMatchObject({ mode: "payment", submit_type: "donate" });
  expect(String(lastCreate?.integration_identifier)).toMatch(/^grandworld_area_fund_[a-z]{8}$/);
  expect(lastCreate).not.toHaveProperty("payment_method_types");
});

test("webhook rejects a bad signature and fulfills a paid session once", async () => {
  const area = geodesicAreaM2(polygon.coordinates[0] as [number, number][]);
  const quote = quoteClaim(area);
  const started = await post({ polygon, amountUsd: quote.totalUsd, label: "Alfama" }, "203.0.113.11");
  const { id } = (await started.json()) as { id: string };
  const session = sessions.get("cs_test_claim_1")!;
  session.payment_status = "paid";
  session.metadata = { claimId: id };
  session.client_reference_id = id;

  const bad = await webhook.POST(new Request("http://test/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": "nope" }, body: "{}" }));
  expect(bad.status).toBe(400);

  const event = JSON.stringify({ type: "checkout.session.completed", data: { object: { id: "cs_test_claim_1" } } });
  const first = await webhook.POST(new Request("http://test/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": "sig_ok" }, body: event }));
  expect(first.status).toBe(200);
  const second = await webhook.POST(new Request("http://test/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": "sig_ok" }, body: event }));
  expect(second.status).toBe(200);

  const listed = (await (await claims.GET()).json()) as { claims: { label: string }[] };
  expect(listed.claims).toHaveLength(1);
  expect(listed.claims[0].label).toBe("Alfama");

  const paid = await status.GET(new Request("http://test/api/checkout/status?session_id=cs_test_claim_1"));
  expect(await paid.json()).toMatchObject({ ok: true, status: "claimed" });
  expect(await store.claimBySession("cs_test_claim_1")).not.toBeNull();
});

test("an unpaid completed session is not claimed", async () => {
  const area = geodesicAreaM2(polygon.coordinates[0] as [number, number][]);
  const quote = quoteClaim(area);
  await post({ polygon, amountUsd: quote.totalUsd }, "203.0.113.12");
  const event = JSON.stringify({ type: "checkout.session.completed", data: { object: { id: "cs_test_claim_1" } } });
  expect((await webhook.POST(new Request("http://test/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": "sig_ok" }, body: event }))).status).toBe(200);
  const listed = (await (await claims.GET()).json()) as { claims: unknown[] };
  expect(listed.claims).toHaveLength(0);
});
