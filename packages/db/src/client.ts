import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = ReturnType<typeof createDatabase>;

/**
 * Create a postgres-js backed Drizzle client. Kept lazy so importing the
 * package never opens a socket (important for Next.js builds).
 */
export function createDatabase(url: string, options?: { max?: number }) {
  const max = options?.max ?? Number(process.env.DATABASE_POOL_MAX ?? 5);
  const client = postgres(url, { max, connect_timeout: 10 });
  return drizzle(client, { schema });
}

let cached: Database | undefined;

export function getDatabase(): Database {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and configure PostgreSQL.");
  }
  cached = createDatabase(url);
  return cached;
}

/** Exposed for scripts/tests that need to release the pool. */
export async function closeDatabase(): Promise<void> {
  if (!cached) return;
  const client = cached.$client;
  cached = undefined;
  await client.end({ timeout: 5 });
}
