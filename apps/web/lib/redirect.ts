/**
 * Only allow same-origin relative paths as post-login destinations. Rejects
 * absolute URLs, protocol-relative URLs, backslashes, control characters, and
 * auth/API endpoints to avoid open redirects.
 */
export function safeCallbackPath(value: unknown, fallback = "/overview"): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 512) return fallback;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (trimmed.includes("\\") || /[\u0000-\u001f\u007f]/.test(trimmed)) return fallback;
  if (trimmed === "/login" || trimmed.startsWith("/login?") || trimmed.startsWith("/api/")) return fallback;
  return trimmed;
}
