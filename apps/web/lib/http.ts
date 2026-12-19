import { NextResponse } from "next/server";
import type { ZodError } from "zod";
import { ApiError } from "./errors";

export interface FieldIssue {
  path: string;
  message: string;
}

export function fieldIssues(error: ZodError): FieldIssue[] {
  return error.issues.slice(0, 12).map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

export function apiJson<T>(
  data: T,
  init?: { status?: number; headers?: HeadersInit },
): NextResponse {
  return NextResponse.json(data, { status: init?.status ?? 200, headers: init?.headers });
}

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: unknown,
  headers?: HeadersInit,
): NextResponse {
  const body: { error: { code: string; message: string; details?: unknown } } = {
    error: { code, message },
  };
  if (details !== undefined) body.error.details = details;
  return NextResponse.json(body, { status, headers });
}

/** Convert thrown errors into consistent JSON error responses. */
export function apiErrorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return apiError(error.status, error.code, error.message, error.details);
  }
  if (isZodError(error)) {
    return apiError(400, "VALIDATION_ERROR", "Request validation failed.", fieldIssues(error));
  }
  // Log only a short message — never request bodies, headers, or DB rows.
  const message = error instanceof Error ? error.message : "unknown error";
  console.error("[openguide] request failed:", message.slice(0, 300));
  return apiError(500, "INTERNAL_ERROR", "Something went wrong on the server.");
}

interface SafeParser<T> {
  safeParse(input: unknown): { success: true; data: T } | { success: false; error: ZodError };
}

function isZodError(error: unknown): error is ZodError {
  if (!(error instanceof Error)) return false;
  const candidate = error as Error & { issues?: unknown };
  return candidate.name === "ZodError" && Array.isArray(candidate.issues);
}

/** Validate unknown input against a Zod schema, throwing a 400 ApiError on failure. */
export function parseWithSchema<T>(schema: SafeParser<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ApiError(400, "VALIDATION_ERROR", "Request validation failed.", fieldIssues(result.error));
  }
  return result.data;
}

/** Read a JSON request body with a hard byte budget. */
export async function readJsonBody(request: Request, maxBytes = 1024 * 1024): Promise<unknown> {
  const raw = await request.text();
  if (Buffer.byteLength(raw, "utf8") > maxBytes) {
    throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Request body is too large.");
  }
  if (!raw.trim()) {
    throw new ApiError(400, "INVALID_JSON", "Request body is required.");
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
}

/** Parse a route `[id]` param and reject anything that is not a UUID. */
export function parseUuidParam(value: string, label = "id"): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new ApiError(400, "INVALID_ID", `Invalid ${label}.`);
  }
  return value;
}
