export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface ErrorEnvelope {
  error?: {
    code?: unknown;
    message?: unknown;
    details?: unknown;
  };
}

function parseErrorEnvelope(payload: unknown): { code: string; message: string; details?: unknown } | null {
  if (typeof payload !== "object" || payload === null) return null;
  const envelope = payload as ErrorEnvelope;
  const error = envelope.error;
  if (!error || typeof error !== "object") return null;
  return {
    code: typeof error.code === "string" ? error.code : "UNKNOWN_ERROR",
    message: typeof error.message === "string" ? error.message : "Request failed.",
    details: error.details,
  };
}

/** Client-side JSON fetch wrapper with consistent errors and 401 redirects. */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
      headers,
    });
  } catch {
    throw new ApiClientError(0, "NETWORK_ERROR", "Could not reach the OpenGuide server. Check your connection.");
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const parsed = parseErrorEnvelope(payload);
    if (response.status === 401 && typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      const callback = `${window.location.pathname}${window.location.search}`;
      window.location.assign(`/login?callbackUrl=${encodeURIComponent(callback)}`);
    }
    throw new ApiClientError(
      response.status,
      parsed?.code ?? `HTTP_${response.status}`,
      parsed?.message ?? `Request failed with status ${response.status}.`,
      parsed?.details,
    );
  }

  return payload as T;
}

export function apiSend<T>(path: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown): Promise<T> {
  return apiFetch<T>(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** Turn any thrown error into a short message safe to display in a toast. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (Array.isArray(error.details)) {
      const messages = error.details
        .map((item) =>
          typeof item === "object" && item !== null && "message" in item
            ? String((item as { message: unknown }).message)
            : "",
        )
        .filter(Boolean);
      if (messages.length > 0) return `${error.message} ${messages[0]}`;
    }
    return error.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong. Please try again.";
}
