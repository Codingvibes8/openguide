function cleanIp(value: string | null | undefined): string | null {
  const trimmed = value?.split(",")[0]?.trim();
  if (!trimmed) return null;
  // Keep only characters plausible in an IP address / hostname to bound key size.
  if (!/^[0-9a-fA-F:.]{3,64}$/.test(trimmed)) return null;
  return trimmed.toLowerCase();
}

/** Best-effort client IP for rate limiting behind a proxy or locally. */
export function getClientIp(request: Request): string {
  const headers = request.headers;
  const forwarded = cleanIp(headers.get("x-forwarded-for"));
  if (forwarded) return forwarded;
  const real = cleanIp(headers.get("x-real-ip"));
  if (real) return real;
  return "local";
}
