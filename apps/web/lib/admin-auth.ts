import { createHash, timingSafeEqual } from "node:crypto";
import type { AdminCredentials } from "./env";

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/** Constant-time string comparison via SHA-256 digests (hides length too). */
function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

/**
 * Validate the self-hosted admin login. Both email and password are always
 * compared so a wrong email takes the same path as a wrong password.
 */
export function verifyAdminCredentials(
  email: string,
  password: string,
  expected: AdminCredentials,
): boolean {
  const normalizedEmail = email.trim().toLowerCase();
  const emailOk = safeEqual(normalizedEmail, expected.email.trim().toLowerCase());
  const passwordOk = safeEqual(password, expected.password);
  return emailOk && passwordOk;
}
