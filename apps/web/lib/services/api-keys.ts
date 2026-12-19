import { eq } from "drizzle-orm";
import { workspaces, type Database } from "@openguide/db";
import {
  decryptApiKeys,
  describeApiKeys,
  encryptApiKeys,
  type ProviderKeyStatus,
} from "@openguide/db/crypto";
import { AI_PROVIDERS, type AiProvider, type WorkspaceApiKeys } from "@openguide/db/types";
import { ApiError } from "../errors";

export interface KeyStatusView {
  configured: ProviderKeyStatus[];
  defaultProvider: AiProvider | null;
  providers: readonly AiProvider[];
}

const MIN_ENCRYPTION_SECRET_LENGTH = 16;

function assertEncryptionAvailable(): void {
  const secret = process.env.API_KEY_ENCRYPTION_KEY;
  if (!secret || secret.length < MIN_ENCRYPTION_SECRET_LENGTH) {
    throw new ApiError(
      503,
      "ENCRYPTION_UNAVAILABLE",
      `API_KEY_ENCRYPTION_KEY must be set to at least ${MIN_ENCRYPTION_SECRET_LENGTH} characters before saving BYOK keys.`,
    );
  }
}

function unreadableKeysError(): ApiError {
  return new ApiError(
    500,
    "KEYS_UNREADABLE",
    "Stored BYOK keys could not be decrypted with the current API_KEY_ENCRYPTION_KEY. Re-save the keys in Settings → AI keys.",
  );
}

function statusView(keys: WorkspaceApiKeys): KeyStatusView {
  return { ...describeApiKeys(keys), providers: AI_PROVIDERS };
}

/** Write-only projection: provider names + masked hints, never raw keys. */
export async function getWorkspaceKeyStatus(
  db: Database,
  workspaceId: string,
): Promise<KeyStatusView | null> {
  const [row] = await db
    .select({ id: workspaces.id, apiKeysEncrypted: workspaces.apiKeysEncrypted })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  if (!row) return null;

  let keys: WorkspaceApiKeys = {};
  if (row.apiKeysEncrypted) {
    try {
      keys = decryptApiKeys(row.apiKeysEncrypted);
    } catch {
      throw unreadableKeysError();
    }
  }
  return statusView(keys);
}

export interface UpdateWorkspaceKeysInput {
  /** Non-empty values replace that provider's key; empty string removes it. */
  keys?: Partial<Record<AiProvider, string>>;
  /** Providers to remove explicitly. */
  clear?: AiProvider[];
  /** `null` clears the default provider; `undefined` leaves it unchanged. */
  defaultProvider?: AiProvider | null;
}

/**
 * Merge a write-only BYOK key update into a workspace. New values are
 * encrypted with AES-256-GCM; the response only contains masked hints.
 */
export async function updateWorkspaceKeys(
  db: Database,
  workspaceId: string,
  input: UpdateWorkspaceKeysInput,
): Promise<KeyStatusView | null> {
  const [row] = await db
    .select({ id: workspaces.id, apiKeysEncrypted: workspaces.apiKeysEncrypted })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  if (!row) return null;
  assertEncryptionAvailable();

  // If the existing ciphertext cannot be read (e.g. the encryption secret
  // rotated), start from a clean object so the user can recover by re-saving.
  let merged: WorkspaceApiKeys = {};
  if (row.apiKeysEncrypted) {
    try {
      merged = decryptApiKeys(row.apiKeysEncrypted);
    } catch {
      merged = {};
    }
  }

  for (const provider of input.clear ?? []) delete merged[provider];

  if (input.keys) {
    for (const provider of AI_PROVIDERS) {
      const incoming = input.keys[provider];
      if (incoming === undefined) continue;
      const trimmed = incoming.trim();
      if (!trimmed) delete merged[provider];
      else merged[provider] = trimmed;
    }
  }

  if (input.defaultProvider !== undefined) {
    if (input.defaultProvider === null) delete merged.defaultProvider;
    else merged.defaultProvider = input.defaultProvider;
  }

  // A default provider without a stored key is meaningless; drop it.
  if (merged.defaultProvider && !merged[merged.defaultProvider]) {
    delete merged.defaultProvider;
  }

  const encrypted = encryptApiKeys(merged);
  await db
    .update(workspaces)
    .set({ apiKeysEncrypted: encrypted, updatedAt: new Date() })
    .where(eq(workspaces.id, workspaceId));

  return statusView(merged);
}

/**
 * Decrypted keys for server-side AI calls only (generate-ai route). Never
 * return this value from an HTTP handler.
 */
export async function getWorkspaceApiKeys(
  db: Database,
  workspaceId: string,
): Promise<WorkspaceApiKeys | null> {
  const [row] = await db
    .select({ id: workspaces.id, apiKeysEncrypted: workspaces.apiKeysEncrypted })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  if (!row) return null;
  if (!row.apiKeysEncrypted) return {};
  try {
    return decryptApiKeys(row.apiKeysEncrypted);
  } catch {
    throw unreadableKeysError();
  }
}
