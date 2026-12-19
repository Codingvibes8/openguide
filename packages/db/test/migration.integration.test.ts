import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashEndUserId } from "../src/events";
import { flowEvents, flowSteps, flows, projects, schema, workspaces } from "../src/schema";

const migrationsDir = fileURLToPath(new URL("../migrations", import.meta.url));

let client: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;

beforeAll(async () => {
  client = new PGlite();
  const sqlFiles = readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const file of sqlFiles) {
    const sqlText = readFileSync(`${migrationsDir}/${file}`, "utf8");
    await client.exec(sqlText);
  }
  db = drizzle(client, { schema });
});

afterAll(async () => {
  await client.close();
});

describe("PostgreSQL migration and schema integration (PGlite)", () => {
  it("creates exactly the five OpenGuide tables", async () => {
    const result = await client.query<{ table_name: string }>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name",
    );
    expect(result.rows.map((row) => row.table_name)).toEqual(["flow_events", "flow_steps", "flows", "projects", "workspaces"]);
  });

  it("enforces defaults, enums, unique keys, and cascading deletes", async () => {
    const [workspace] = await db
      .insert(workspaces)
      .values({ name: "Integration Lab", plan: "pro", apiKeysEncrypted: "v1.fake.payload.value" })
      .returning();
    expect(workspace?.id).toBeTruthy();
    expect(workspace?.createdAt).toBeInstanceOf(Date);
    expect(workspace?.plan).toBe("pro");

    const [project] = await db
      .insert(projects)
      .values({ workspaceId: workspace!.id, name: "Demo", publicKey: "pk_test_integration", allowedOrigins: ["http://localhost:3000"] })
      .returning();
    expect(project?.themeJson.primaryColor).toBe("#10b981");
    expect(project?.allowedOrigins).toEqual(["http://localhost:3000"]);

    await expect(
      db.insert(projects).values({ workspaceId: workspace!.id, name: "Duplicate", publicKey: "pk_test_integration" }),
    ).rejects.toThrow();

    const [flow] = await db
      .insert(flows)
      .values({ projectId: project!.id, name: "Onboarding tour", type: "tour", urlPattern: "/app*", status: "published" })
      .returning();
    expect(flow?.targetingRules).toEqual({});

    const insertedSteps = await db
      .insert(flowSteps)
      .values([
        { flowId: flow!.id, orderIndex: 0, cssSelector: "#one", title: "One", bodyMarkdown: "First", placement: "bottom", triggerNext: "next_btn" },
        { flowId: flow!.id, orderIndex: 1, cssSelector: "#two", title: "Two", bodyMarkdown: "Second", placement: "top", triggerNext: "click" },
      ])
      .returning();
    expect(insertedSteps).toHaveLength(2);

    // (flow_id, order_index) must be unique.
    await expect(
      db.insert(flowSteps).values({ flowId: flow!.id, orderIndex: 0, cssSelector: "#dupe", title: "Dupe", bodyMarkdown: "" }),
    ).rejects.toThrow();

    const hashed = hashEndUserId("integration-user-1", "integration-salt-value");
    await db.insert(flowEvents).values([
      { flowId: flow!.id, stepId: insertedSteps[0]!.id, endUserId: hashed, eventType: "impression" },
      { flowId: flow!.id, stepId: insertedSteps[0]!.id, endUserId: hashed, eventType: "step_completed" },
      { flowId: flow!.id, stepId: null, endUserId: hashed, eventType: "completed" },
    ]);

    const events = await db.select().from(flowEvents).where(eq(flowEvents.flowId, flow!.id));
    expect(events).toHaveLength(3);
    expect(events.every((event) => event.endUserId === hashed && event.endUserId.startsWith("u_"))).toBe(true);
    expect(events.some((event) => event.endUserId.includes("integration-user-1"))).toBe(false);

    // Deleting a step nulls the event reference rather than deleting history.
    await db.delete(flowSteps).where(eq(flowSteps.id, insertedSteps[0]!.id));
    const afterStepDelete = await db.select().from(flowEvents).where(eq(flowEvents.eventType, "impression"));
    expect(afterStepDelete[0]?.stepId).toBeNull();

    // Reject invalid enum values at the database boundary.
    await expect(
      client.query("INSERT INTO flows (project_id, name, type) VALUES ($1, 'Bad', 'popup')", [project!.id]),
    ).rejects.toThrow();

    // Deleting the workspace cascades through every child table.
    await db.delete(workspaces).where(eq(workspaces.id, workspace!.id));
    expect(await db.select().from(projects)).toHaveLength(0);
    expect(await db.select().from(flows)).toHaveLength(0);
    expect(await db.select().from(flowSteps)).toHaveLength(0);
    expect(await db.select().from(flowEvents)).toHaveLength(0);
  });
});
