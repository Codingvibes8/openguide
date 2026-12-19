import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { closeDatabase, getDatabase } from "./client";

const migrationsFolder = fileURLToPath(new URL("../migrations", import.meta.url));

async function main(): Promise<void> {
  const db = getDatabase();
  console.log(`[openguide] applying migrations from ${migrationsFolder}`);
  await migrate(db, { migrationsFolder });
  console.log("[openguide] migrations applied");
}

main()
  .catch((error: unknown) => {
    console.error("[openguide] migration failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabase();
  });
