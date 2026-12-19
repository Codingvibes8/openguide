/** Runtime environment helpers for the web app. Everything is read lazily. */

const DEFAULT_APP_URL = "http://localhost:3000";

export function getAppUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim() ||
    DEFAULT_APP_URL;
  try {
    const url = new URL(raw);
    if (url.protocol === "http:" || url.protocol === "https:") return url.origin;
  } catch {
    // fall through
  }
  return DEFAULT_APP_URL;
}

export function isClerkEnabled(): boolean {
  return process.env.AUTH_PROVIDER?.trim().toLowerCase() === "clerk";
}

export function isBillingEnabled(): boolean {
  return process.env.FEATURE_BILLING?.trim().toLowerCase() === "true";
}

export function getEventRateLimit(): number {
  const value = Number(process.env.EVENT_RATE_LIMIT_PER_MINUTE);
  if (!Number.isFinite(value) || value <= 0) return 240;
  return Math.max(1, Math.min(10_000, Math.floor(value)));
}

export interface AdminCredentials {
  email: string;
  password: string;
}

/**
 * Credentials for the self-hosted Auth.js admin account. Defaults match
 * `.env.example` / docker-compose so local development works out of the box;
 * production deployments should always override both values.
 */
export function getAdminCredentials(): AdminCredentials {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase() || "admin@openguide.local";
  const password = process.env.ADMIN_PASSWORD?.trim() || "openguide-demo";
  return { email, password };
}

/** Default allowed origins for brand-new projects: the app origin plus localhost. */
export function getDefaultAllowedOrigins(): string[] {
  const origins = new Set<string>([getAppUrl(), "http://localhost:3000", "http://127.0.0.1:3000"]);
  return [...origins];
}
