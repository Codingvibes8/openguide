import { createHmac } from "node:crypto";

const DEV_FALLBACK_SALT = "openguide-development-salt-do-not-use-in-production";
const MIN_SALT_LENGTH = 8;

function resolveSalt(salt?: string): string {
  const value = salt ?? process.env.USER_HASH_SALT;
  if (value && value.length >= MIN_SALT_LENGTH) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error(`USER_HASH_SALT must be at least ${MIN_SALT_LENGTH} characters in production.`);
  }
  return DEV_FALLBACK_SALT;
}

/**
 * Hash a visitor identifier with HMAC-SHA256 before it reaches SQL.
 * Deterministic per salt (so funnels can count unique users) and one-way.
 */
export function hashEndUserId(endUserId: string, salt?: string): string {
  const normalized = endUserId.trim();
  if (normalized.length === 0) throw new Error("endUserId must not be empty.");
  if (normalized.length > 256) throw new Error("endUserId is too long.");
  const digest = createHmac("sha256", resolveSalt(salt)).update(normalized, "utf8").digest("hex");
  return `u_${digest.slice(0, 32)}`;
}

/** True for values shaped like the output of `hashEndUserId`. */
export function isHashedEndUserId(value: string): boolean {
  return /^u_[0-9a-f]{32}$/.test(value);
}
