import type { UserTraits } from "@openguide/db/types";
import { createStore, type StorageLike } from "./storage";

export interface ScriptConfig {
  publicKey: string;
  apiBase: string;
  userId: string;
  traits: UserTraits;
}

const MAX_TRAIT_KEYS = 24;
const MAX_TRAIT_STRING = 200;

/** Parse `data-traits` defensively; only JSON primitives survive. */
export function parseTraits(raw: string | null | undefined): UserTraits {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
  const traits: UserTraits = {};
  let count = 0;
  for (const [key, value] of Object.entries(parsed)) {
    if (count >= MAX_TRAIT_KEYS) break;
    if (key.length === 0 || key.length > 64) continue;
    if (typeof value === "string") {
      traits[key] = value.slice(0, MAX_TRAIT_STRING);
    } else if (typeof value === "number" && Number.isFinite(value)) {
      traits[key] = value;
    } else if (typeof value === "boolean" || value === null) {
      traits[key] = value;
    } else {
      continue;
    }
    count += 1;
  }
  return traits;
}

function generateId(): string {
  try {
    const uuid = globalThis.crypto?.randomUUID?.();
    if (uuid) return `anon_${uuid}`;
  } catch {
    // fall through to Math.random
  }
  return `anon_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

/** Reuse a stable anonymous visitor ID per public key, or honor `data-user-id`. */
export function resolveUserId(publicKey: string, supplied: string | undefined, backing?: StorageLike | null): string {
  const clean = supplied?.trim();
  if (clean) return clean.slice(0, 128);
  const store = createStore(backing);
  const storageKey = `og_uid_${publicKey}`;
  const existing = store.get(storageKey);
  if (existing) return existing;
  const generated = generateId();
  store.set(storageKey, generated);
  return generated;
}

function resolveApiBase(rawApiBase: string | undefined, scriptSrc: string, origin: string): string {
  const candidate = rawApiBase?.trim() || scriptSrc || origin;
  try {
    const url = new URL(candidate, origin);
    if (url.protocol === "http:" || url.protocol === "https:") return url.origin;
  } catch {
    // fall through
  }
  return origin;
}

/** Read the bootstrap config from the script tag that loaded og.js. */
export function readScriptConfig(
  script: HTMLScriptElement | null,
  pageOrigin: string,
  storage?: StorageLike | null,
): ScriptConfig | null {
  if (!script) return null;
  const publicKey = script.dataset.key?.trim();
  if (!publicKey) return null;
  const scriptSrc = script.src || pageOrigin;
  return {
    publicKey,
    apiBase: resolveApiBase(script.dataset.api, scriptSrc, pageOrigin),
    userId: resolveUserId(publicKey, script.dataset.userId, storage),
    traits: parseTraits(script.dataset.traits),
  };
}
