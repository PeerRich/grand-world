import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { Redis } from "@upstash/redis";
import type { Ring } from "./geo";

export type ClaimRecord = {
  id: string;
  ring: Ring;
  areaM2: number;
  estimateUsd: number;
  amountUsd: number;
  amountCents: number;
  name: string;
  label: string;
  note: string;
  locale: string;
  sessionId: string;
  createdAt: string;
};

export type PendingClaim = Omit<ClaimRecord, "sessionId" | "createdAt"> & { createdAt: string };

export type PublicClaim = {
  id: string;
  ring: Ring;
  areaM2: number;
  amountUsd: number;
  name: string;
  label: string;
  createdAt: string;
};

const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token, retry: { retries: 1 } }) : null;

type Memory = {
  claims: Map<string, ClaimRecord>;
  pending: Map<string, PendingClaim>;
  sessions: Map<string, string>;
  limits: Map<string, { n: number; until: number }>;
};

const g = globalThis as typeof globalThis & { __gwClaimMemory?: Memory };
const memory = (): Memory => (g.__gwClaimMemory ??= { claims: new Map(), pending: new Map(), sessions: new Map(), limits: new Map() });

const WINDOW_MS = 600_000;
const MAX_ATTEMPTS = 8;

export const claimsUseMemory = () => !redis;

export const publicClaim = (c: ClaimRecord): PublicClaim => ({
  id: c.id,
  ring: c.ring,
  areaM2: c.areaM2,
  amountUsd: c.amountUsd,
  name: c.name,
  label: c.label,
  createdAt: c.createdAt,
});

export async function listClaims(): Promise<PublicClaim[]> {
  if (!redis) return [...memory().claims.values()].map(publicClaim).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const rows = await redis.hgetall<Record<string, ClaimRecord>>("gw:claims");
  if (!rows) return [];
  return Object.values(rows)
    .map(publicClaim)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function claimedRings(): Promise<Ring[]> {
  return (await listClaims()).map((c) => c.ring);
}

export async function savePending(pending: PendingClaim): Promise<void> {
  if (!redis) {
    memory().pending.set(pending.id, pending);
    return;
  }
  await redis.set(`gw:claim:pending:${pending.id}`, pending, { ex: 86_400 });
}

export async function readPending(id: string): Promise<PendingClaim | null> {
  if (!redis) return memory().pending.get(id) ?? null;
  return (await redis.get<PendingClaim>(`gw:claim:pending:${id}`)) ?? null;
}

export async function claimBySession(sessionId: string): Promise<ClaimRecord | null> {
  if (!redis) {
    const id = memory().sessions.get(sessionId);
    return id ? (memory().claims.get(id) ?? null) : null;
  }
  const id = await redis.get<string>(`gw:claim:session:${sessionId}`);
  if (!id) return null;
  return (await redis.hget<ClaimRecord>("gw:claims", id)) ?? null;
}

/**
 * Persist a paid claim once. A second webhook or a replay of the same
 * Checkout Session returns the existing record and writes nothing new.
 */
export async function fulfillClaim(sessionId: string, pending: PendingClaim): Promise<ClaimRecord> {
  const existing = await claimBySession(sessionId);
  if (existing) return existing;

  const record: ClaimRecord = { ...pending, sessionId, createdAt: new Date().toISOString() };

  if (!redis) {
    const mem = memory();
    if (mem.sessions.has(sessionId)) return mem.claims.get(mem.sessions.get(sessionId)!)!;
    mem.sessions.set(sessionId, record.id);
    mem.claims.set(record.id, record);
    mem.pending.delete(pending.id);
    return record;
  }

  const locked = await redis.set(`gw:claim:session:${sessionId}`, record.id, { nx: true });
  if (locked !== "OK") {
    const again = await claimBySession(sessionId);
    if (again) return again;
  }
  await redis.hset("gw:claims", { [record.id]: record });
  await redis.del(`gw:claim:pending:${pending.id}`);
  return record;
}

export async function rateLimit(ip: string, key: string): Promise<boolean> {
  const id = createHash("sha256").update(ip).digest("hex").slice(0, 24);
  if (!redis) {
    const mem = memory();
    const slot = ` ${key}:${id}`;
    const now = Date.now();
    const prev = mem.limits.get(slot);
    if (!prev || prev.until < now) {
      mem.limits.set(slot, { n: 1, until: now + WINDOW_MS });
      return true;
    }
    prev.n += 1;
    return prev.n <= MAX_ATTEMPTS;
  }
  const limitKey = `gw:limit:${key}:${id}`;
  const [attempts] = await redis.pipeline().incr(limitKey).expire(limitKey, 600, "NX").exec<[number, number]>();
  return attempts <= MAX_ATTEMPTS;
}

export const newClaimId = () => randomUUID();

export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
