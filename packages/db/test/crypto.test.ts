import { describe, expect, it } from "vitest";
import {
  decryptApiKeys,
  decryptSecret,
  describeApiKeys,
  encryptApiKeys,
  encryptSecret,
  maskApiKey,
  normalizeApiKeys,
} from "../src/crypto";

const SECRET = "unit-test-encryption-secret-0123456789";
const OTHER_SECRET = "a-completely-different-secret-9876543210";

describe("AES-256-GCM secret encryption", () => {
  it("round-trips plaintext", () => {
    const ciphertext = encryptSecret("sk-test-1234567890", SECRET);
    expect(ciphertext).not.toContain("sk-test");
    expect(ciphertext.startsWith("v1.")).toBe(true);
    expect(ciphertext.split(".")).toHaveLength(4);
    expect(decryptSecret(ciphertext, SECRET)).toBe("sk-test-1234567890");
  });

  it("uses a fresh IV so identical plaintexts produce different ciphertexts", () => {
    const a = encryptSecret("same-value", SECRET);
    const b = encryptSecret("same-value", SECRET);
    expect(a).not.toBe(b);
    expect(decryptSecret(a, SECRET)).toBe("same-value");
    expect(decryptSecret(b, SECRET)).toBe("same-value");
  });

  it("handles unicode plaintext", () => {
    const value = "clé-🔐-鍵";
    expect(decryptSecret(encryptSecret(value, SECRET), SECRET)).toBe(value);
  });

  it("rejects tampered ciphertext or auth tags", () => {
    const ciphertext = encryptSecret("sk-test-1234567890", SECRET);
    const parts = ciphertext.split(".");
    const data = parts[3] ?? "";
    const flipped = (data[0] === "A" ? "B" : "A") + data.slice(1);
    const tampered = [parts[0], parts[1], parts[2], flipped].join(".");
    expect(() => decryptSecret(tampered, SECRET)).toThrow();
    const tag = parts[2] ?? "";
    const badTag = [parts[0], parts[1], (tag[0] === "A" ? "B" : "A") + tag.slice(1), parts[3]].join(".");
    expect(() => decryptSecret(badTag, SECRET)).toThrow();
  });

  it("rejects the wrong key and malformed payloads", () => {
    const ciphertext = encryptSecret("secret", SECRET);
    expect(() => decryptSecret(ciphertext, OTHER_SECRET)).toThrow();
    expect(() => decryptSecret("v2.a.b.c", SECRET)).toThrow(/Unsupported/);
    expect(() => decryptSecret("not-a-payload", SECRET)).toThrow(/Unsupported/);
    expect(() => encryptSecret("secret", "too-short")).toThrow(/API_KEY_ENCRYPTION_KEY/);
  });
});

describe("BYOK key helpers", () => {
  it("normalizes arbitrary objects and drops unknown fields/blank keys", () => {
    expect(
      normalizeApiKeys({
        openai: "  sk-openai  ",
        anthropic: "",
        google: 42,
        defaultProvider: "anthropic",
        extra: "nope",
      }),
    ).toEqual({ openai: "sk-openai", defaultProvider: "anthropic" });
    expect(normalizeApiKeys(null)).toEqual({});
    expect(normalizeApiKeys({ defaultProvider: "bogus" })).toEqual({});
  });

  it("encrypts and decrypts a workspace key blob", () => {
    const keys = { openai: "sk-openai-123456", anthropic: "sk-ant-987654", defaultProvider: "anthropic" as const };
    const encrypted = encryptApiKeys(keys, SECRET);
    expect(encrypted).not.toContain("sk-openai");
    expect(encrypted).not.toContain("sk-ant");
    expect(decryptApiKeys(encrypted, SECRET)).toEqual(keys);
    expect(decryptApiKeys(null, SECRET)).toEqual({});
    expect(decryptApiKeys(undefined, SECRET)).toEqual({});
  });

  it("writes a description that masks keys and never exposes raw values", () => {
    const keys = { openai: "sk-openai-123456", google: "AIza-super-secret-key", defaultProvider: "google" as const };
    const description = describeApiKeys(keys);
    expect(description.defaultProvider).toBe("google");
    expect(description.configured).toEqual([
      { provider: "openai", masked: "••••••••3456" },
      { provider: "google", masked: "••••••••-key" },
    ]);
    const serialized = JSON.stringify(description);
    expect(serialized).not.toContain("sk-openai-123456");
    expect(serialized).not.toContain("AIza-super-secret-key");
  });

  it("masks short and normal API keys safely", () => {
    expect(maskApiKey("abc")).toBe("••••••••");
    expect(maskApiKey("sk-12345678")).toBe("••••••••5678");
  });
});
