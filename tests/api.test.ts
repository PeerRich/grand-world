import { beforeEach, expect, mock, test } from "bun:test";

const rows = new Map<string, Record<string, unknown>>();
let attempts = 0;
let broken = false;

process.env.UPSTASH_REDIS_REST_URL = "https://example.invalid";
process.env.UPSTASH_REDIS_REST_TOKEN = "test";
mock.module("server-only", () => ({}));
mock.module("@upstash/redis", () => ({
  Redis: class {
    pipeline() {
      const chain = { incr: () => chain, expire: () => chain, exec: async () => { if (broken) throw new Error("down"); return [++attempts, 1]; } };
      return chain;
    }
    hget = async (key: string, field: string) => rows.get(`${key}/${field}`) ?? null;
    hset = async (key: string, v: Record<string, Record<string, unknown>>) => { for (const [f, r] of Object.entries(v)) rows.set(`${key}/${f}`, r); };
    ping = async () => "PONG";
  },
}));
const waitlist = await import("../app/api/waitlist/route");
const foundation = await import("../app/api/foundation/route");
const post = (route: { POST: (r: Request) => Promise<Response> }, body: unknown) =>
  route.POST(new Request("http://test/api", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));
const application = { name: "Ada", email: "ada@example.com", role: "design", message: "I would like to model my own street." };

beforeEach(() => {
  rows.clear();
  attempts = 0;
  broken = false;
});

test("waitlist keeps one row per address, ignores unknown platforms and remembers Steam", async () => {
  expect((await post(waitlist, { email: "A@Example.com", platforms: ["mac", "toaster"], steam: true })).status).toBe(200);
  expect((await post(waitlist, { email: "a@example.com", platforms: ["linux"] })).status).toBe(200);
  expect(rows.size).toBe(1);
  expect(rows.get("gw:waitlist/a@example.com")).toMatchObject({ platforms: ["linux"], steam: true });
});

test("bad input is refused and nothing is stored", async () => {
  for (const body of ["not json", [], { email: "nope" }, { email: 5 }, { email: "a b@example.com" }]) expect((await post(waitlist, body)).status).toBe(400);
  for (const [field, value] of [["name", " "], ["email", "x@"], ["role", "boss"], ["message", "short"]] as const) {
    const res = await post(foundation, { ...application, [field]: value });
    expect(await res.json()).toEqual({ ok: false, error: field });
  }
  expect(rows.size).toBe(0);
});

test("a second application does not replace the first", async () => {
  await post(foundation, application);
  await post(foundation, { ...application, name: "Someone else", github: `@${"g".repeat(39)}` });
  expect([...rows.values()].map((r) => r.name)).toEqual(["Ada", "Someone else"]);
  expect([...rows.values()][1].github).toBe("g".repeat(39));
});

test("bots, floods and outages", async () => {
  expect((await post(waitlist, { email: "bot@example.com", website: "spam" })).status).toBe(200);
  expect(rows.size).toBe(0);
  attempts = 8;
  expect((await post(waitlist, { email: "a@example.com" })).status).toBe(429);
  broken = true;
  expect((await post(waitlist, { email: "a@example.com" })).status).toBe(503);
});
