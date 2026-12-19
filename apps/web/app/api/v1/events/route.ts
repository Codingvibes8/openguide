import { NextResponse, type NextRequest } from "next/server";
import { getDatabase } from "@openguide/db";
import { corsHeaders, evaluatePublicOrigin, normalizeOrigin } from "@/lib/cors";
import { ApiError } from "@/lib/errors";
import { getEventRateLimiter } from "@/lib/event-limiter";
import { apiError, apiErrorResponse, apiJson, parseWithSchema } from "@/lib/http";
import { eventBatchSchema } from "@/lib/ingestion";
import { getClientIp } from "@/lib/request-ip";
import { ingestEventBatch } from "@/lib/services/ingestion";
import { getPublicProject } from "@/lib/services/widget";

const MAX_BODY_BYTES = 256 * 1024;

/**
 * Preflight. The widget posts `text/plain` JSON so sendBeacon/fetch normally
 * skip preflight entirely; reflect the origin here and enforce the project
 * allowlist on the actual POST below.
 */
export function OPTIONS(request: NextRequest) {
  const origin = normalizeOrigin(request.headers.get("origin"));
  if (!origin) {
    return new NextResponse(null, { status: 204, headers: { Allow: "POST, OPTIONS" } });
  }
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(origin, { methods: "POST,OPTIONS", headers: "content-type" }),
  });
}

/**
 * Public event ingestion.
 * POST /api/v1/events  body: { key, endUserId | anonId, events: [...] }
 * Accepts JSON regardless of Content-Type so sendBeacon works without preflight.
 */
export async function POST(request: NextRequest) {
  try {
    const verdict = getEventRateLimiter().check(getClientIp(request));
    if (!verdict.allowed) {
      return apiError(
        429,
        "RATE_LIMITED",
        "Too many event requests. Slow down and retry shortly.",
        { retryAfterSeconds: verdict.retryAfterSeconds },
        { "Retry-After": String(verdict.retryAfterSeconds) },
      );
    }

    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
      throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Event batch exceeds 256 KB.");
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON.");
    }
    const batch = parseWithSchema(eventBatchSchema, parsed);

    const db = getDatabase();
    const project = await getPublicProject(db, batch.key);
    if (!project) throw new ApiError(404, "UNKNOWN_KEY", "Unknown public key.");

    const requestOrigin = normalizeOrigin(request.headers.get("origin"));
    let allowedOrigin: string | null = null;
    if (requestOrigin) {
      const evaluation = evaluatePublicOrigin(requestOrigin, undefined, project.allowedOrigins);
      if (!evaluation.allowed) {
        throw new ApiError(403, "ORIGIN_NOT_ALLOWED", "This origin is not allowed for this project.");
      }
      allowedOrigin = evaluation.origin;
    }

    const result = await ingestEventBatch(db, batch);
    if (!result.ok) throw new ApiError(404, "UNKNOWN_KEY", "Unknown public key.");
    if (result.accepted === 0) {
      throw new ApiError(422, "NO_VALID_EVENTS", "None of the events matched this project's flows and steps.");
    }

    return apiJson(
      { accepted: result.accepted, rejected: result.rejected },
      {
        status: 202,
        headers: { ...corsHeaders(allowedOrigin, { methods: "POST,OPTIONS" }), "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
