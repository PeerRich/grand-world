import { listClaims } from "@/lib/claims";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const claims = await listClaims();
    return Response.json({ ok: true, claims, storage: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL ? "redis" : "memory" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[claims] could not list claims:", error instanceof Error ? error.message : "unknown error");
    return Response.json({ ok: false, error: "unavailable" }, { status: 503 });
  }
}
