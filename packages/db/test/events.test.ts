import { afterEach, describe, expect, it } from "vitest";
import { hashEndUserId, isHashedEndUserId } from "../src/events";

const originalSalt = process.env.USER_HASH_SALT;
const originalNodeEnv = process.env.NODE_ENV;

afterEach(() => {
  if (originalSalt === undefined) delete process.env.USER_HASH_SALT;
  else process.env.USER_HASH_SALT = originalSalt;
  process.env.NODE_ENV = originalNodeEnv;
});

describe("hashEndUserId", () => {
  it("returns a deterministic, prefixed HMAC digest", () => {
    const first = hashEndUserId("user-123", "test-salt-value");
    const second = hashEndUserId("user-123", "test-salt-value");
    expect(first).toBe(second);
    expect(first).toMatch(/^u_[0-9a-f]{32}$/);
    expect(isHashedEndUserId(first)).toBe(true);
    expect(first).not.toContain("user-123");
  });

  it("produces different digests for different users", () => {
    expect(hashEndUserId("user-123", "test-salt-value")).not.toBe(hashEndUserId("user-456", "test-salt-value"));
  });

  it("produces different digests for different salts (pepper rotation)", () => {
    expect(hashEndUserId("user-123", "salt-one-long")).not.toBe(hashEndUserId("user-123", "salt-two-long"));
  });

  it("trims surrounding whitespace before hashing", () => {
    expect(hashEndUserId("  user-123  ", "test-salt-value")).toBe(hashEndUserId("user-123", "test-salt-value"));
  });

  it("reads USER_HASH_SALT from the environment by default", () => {
    process.env.USER_HASH_SALT = "environment-salt-value";
    const fromEnv = hashEndUserId("user-123");
    expect(fromEnv).toBe(hashEndUserId("user-123", "environment-salt-value"));
  });

  it("rejects empty identifiers and overly long identifiers", () => {
    expect(() => hashEndUserId("   ", "test-salt-value")).toThrow(/empty/i);
    expect(() => hashEndUserId("x".repeat(257), "test-salt-value")).toThrow(/long/i);
  });

  it("refuses to use the development fallback in production", () => {
    delete process.env.USER_HASH_SALT;
    process.env.NODE_ENV = "production";
    expect(() => hashEndUserId("user-123")).toThrow(/USER_HASH_SALT/);
    expect(hashEndUserId("user-123", "a-real-production-salt")).toMatch(/^u_[0-9a-f]{32}$/);
  });

  it("never treats raw identifiers as hashed", () => {
    expect(isHashedEndUserId("user-123")).toBe(false);
    expect(isHashedEndUserId("u_short")).toBe(false);
    expect(isHashedEndUserId("u_" + "Z".repeat(32))).toBe(false);
  });
});
