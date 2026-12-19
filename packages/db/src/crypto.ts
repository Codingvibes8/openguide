import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { AI_PROVIDERS, type AiProvider, type WorkspaceApiKeys } from "./types";

const ALGORITHM = "aes-256-gcm";
const VERSION = "v1";
const IV_BYTES = 12;
const MIN_SECRET_LENGTH = 16;

function resolveSecret(secret?: string): string {
  const value = secret ?? process.env.API_KEY_ENCRYPTION_KEY;
  if (!value || value.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `API_KEY_ENCRYPTION_KEY must be set to at least ${MIN_SECRET_LENGTH} characters to encrypt or decrypt BYOK keys.`,
    );
  }
  return value;
}

function deriveKey(secret: string): Buffer {
  // SHA-256 gives us exactly 32 bytes regardless of the env string's length.
  return createHash("sha256").update(secret, "utf8").digest();
}

/** AES-256-GCM encrypt. Returns `v1.<iv>.<authTag>.<ciphertext>` in base64url. */
export function encryptSecret(plaintext: string, secret?: string): string {
  const key = deriveKey(resolveSecret(secret));
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

/** Decrypt a value produced by `encryptSecret`. Throws on tampering or wrong key. */
export function decryptSecret(payload: string, secret?: string): string {
  const parts = payload.split(".");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("Unsupported or malformed encrypted payload.");
  }
  const [, ivPart, tagPart, dataPart] = parts;
  if (!ivPart || !tagPart || !dataPart) throw new Error("Malformed encrypted payload.");
  const key = deriveKey(resolveSecret(secret));
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivPart, "base64url"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAiProvider(value: unknown): value is AiProvider {
  return typeof value === "string" && (AI_PROVIDERS as readonly string[]).includes(value);
}

/** Validate an arbitrary object into the BYOK key shape. Unknown fields are dropped. */
export function normalizeApiKeys(input: unknown): WorkspaceApiKeys {
  if (!isRecord(input)) return {};
  const result: WorkspaceApiKeys = {};
  for (const provider of AI_PROVIDERS) {
    const value = input[provider];
    if (typeof value === "string" && value.trim().length > 0) {
      result[provider] = value.trim();
    }
  }
  if (isAiProvider(input.defaultProvider)) {
    result.defaultProvider = input.defaultProvider;
  }
  return result;
}

export function encryptApiKeys(keys: WorkspaceApiKeys, secret?: string): string {
  return encryptSecret(JSON.stringify(normalizeApiKeys(keys)), secret);
}

/** Decrypt the workspace key blob. Missing ciphertext means "no keys configured". */
export function decryptApiKeys(payload: string | null | undefined, secret?: string): WorkspaceApiKeys {
  if (!payload) return {};
  const plaintext = decryptSecret(payload, secret);
  let parsed: unknown;
  try {
    parsed = JSON.parse(plaintext);
  } catch {
    throw new Error("Decrypted BYOK key payload is not valid JSON.");
  }
  return normalizeApiKeys(parsed);
}

/** UI-safe masking: never reveals more than the last four characters. */
export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 4) return "••••••••";
  return `••••••••${trimmed.slice(-4)}`;
}

export interface ProviderKeyStatus {
  provider: AiProvider;
  masked: string;
}

/** Write-only projection for APIs/UI: configured provider names and masked hints. */
export function describeApiKeys(keys: WorkspaceApiKeys): {
  configured: ProviderKeyStatus[];
  defaultProvider: AiProvider | null;
} {
  const configured: ProviderKeyStatus[] = [];
  for (const provider of AI_PROVIDERS) {
    const value = keys[provider];
    if (value) configured.push({ provider, masked: maskApiKey(value) });
  }
  return {
    configured,
    defaultProvider: keys.defaultProvider ?? configured[0]?.provider ?? null,
  };
}
