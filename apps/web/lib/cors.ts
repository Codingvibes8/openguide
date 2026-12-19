import { isOriginAllowed, resolveRequestOrigin } from "@openguide/db/matching";

/** Parse an Origin header or absolute URL into an http(s) origin, or null. */
export function normalizeOrigin(value: string | null | undefined): string | null {
  if (!value || value === "null") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export interface CorsOptions {
  methods?: string;
  headers?: string;
  maxAgeSeconds?: number;
}

/**
 * CORS headers for an already-validated origin. Always emits `Vary: Origin`
 * so shared caches never serve one origin's headers to another.
 */
export function corsHeaders(origin: string | null, options: CorsOptions = {}): Record<string, string> {
  if (!origin) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": options.methods ?? "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": options.headers ?? "content-type",
    "Access-Control-Max-Age": String(options.maxAgeSeconds ?? 600),
    Vary: "Origin",
  };
}

export interface OriginEvaluation {
  origin: string | null;
  allowed: boolean;
}

/**
 * Evaluate the origin of a public widget request against a project's
 * allowlist. Falls back to the page URL origin when the browser omits Origin
 * (common on same-origin GETs).
 */
export function evaluatePublicOrigin(
  requestOrigin: string | null | undefined,
  pageUrl: string | null | undefined,
  allowedOrigins: readonly string[],
): OriginEvaluation {
  const origin = resolveRequestOrigin(requestOrigin, pageUrl ?? undefined);
  if (!origin) return { origin: null, allowed: false };
  return { origin, allowed: isOriginAllowed(origin, allowedOrigins) };
}
