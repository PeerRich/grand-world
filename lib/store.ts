import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { Redis } from "@upstash/redis";

export type ErrorCode = "email" | "name" | "role" | "message" | "limit" | "unavailable" | "invalid";

// Vercel's Upstash integration can inject either naming scheme.
const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token, retry: { retries: 1 } }) : null;

const WINDOW = 600;
const MAX_ATTEMPTS = 8;

const fail = (error: ErrorCode, status: number) => Response.json({ ok: false, error }, { status });

/** Allows ordinary addresses and rejects obvious typos; delivery is the real test. */
export const isEmail = (v: string) => v.length <= 254 && /^[^\s@<>"]+@[^\s@<>".]+(\.[^\s@<>".]+)+$/.test(v);
export const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * Shared body of both sign-up endpoints: parse, drop bots, validate, rate-limit
 * and store. The waitlist keeps one record per address, the foundation keeps
 * every application. Nothing is reported as saved unless
 * Redis confirmed the write.
 */
export async function intake(
  req: Request,
  key: "waitlist" | "foundation",
  parse: (body: Record<string, unknown>) => { email: string; record: Record<string, unknown> } | ErrorCode,
): Promise<Response> {
  if (Number(req.headers.get("content-length") ?? 0) > 20_000) return fail("invalid", 413);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("invalid", 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("invalid", 400);
  const input = body as Record<string, unknown>;
  // Honeypot field: people never see it, form-filling bots do.
  if (text(input.website, 10)) return Response.json({ ok: true });

  const parsed = parse(input);
  if (typeof parsed === "string") return fail(parsed, 400);
  if (!redis) {
    console.error(`[${key}] Upstash Redis is not configured`);
    return fail("unavailable", 503);
  }
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
    const limitKey = `gw:limit:${key}:${createHash("sha256").update(ip).digest("hex").slice(0, 24)}`;
    const [attempts] = await redis.pipeline().incr(limitKey).expire(limitKey, WINDOW, "NX").exec<[number, number]>();
    if (attempts > MAX_ATTEMPTS) return fail("limit", 429);

    const id = parsed.email.toLowerCase();
    const now = new Date().toISOString();
    if (key === "foundation") {
      // Addresses are not verified, so a later application must never replace an earlier one.
      await redis.hset(`gw:${key}`, { [`${id}#${randomUUID()}`]: { ...parsed.record, email: id, createdAt: now } });
      return Response.json({ ok: true });
    }
    const previous = await redis.hget<Record<string, unknown>>(`gw:${key}`, id);
    await redis.hset(`gw:${key}`, {
      [id]: { ...previous, ...parsed.record, email: id, createdAt: previous?.createdAt ?? now, updatedAt: now },
    });
    return Response.json({ ok: true });
  } catch (error) {
    console.error(`[${key}] could not store entry:`, error instanceof Error ? error.message : "unknown error");
    return fail("unavailable", 503);
  }
}

let checked = { at: 0, ready: false };

/** Health check used after a deploy. Reveals only whether storage answers. */
export async function health(): Promise<Response> {
  // One ping per half minute and instance, so polling this route cannot drain the store's quota.
  if (Date.now() - checked.at > 30_000) {
    let ready = false;
    try {
      ready = (await redis?.ping()) === "PONG";
    } catch {
      ready = false;
    }
    checked = { at: Date.now(), ready };
  }
  const { ready } = checked;
  return Response.json({ ok: ready }, { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
