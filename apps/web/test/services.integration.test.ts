import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AiGenerationError, generateTour, isSafeSelector } from "@openguide/ai-builder";
import { schema, type Database } from "@openguide/db";
import { flowEvents, flowSteps, workspaces } from "@openguide/db";
import { hashEndUserId, isHashedEndUserId } from "@openguide/db/events";
import type {
  FlowStatus,
  FlowType,
  StepPlacement,
  TargetingRules,
  TriggerNext,
} from "@openguide/db/types";
import { getAppUrl } from "@/lib/env";
import type { EventBatchInput } from "@/lib/ingestion";
import { getWorkspaceKeyStatus, updateWorkspaceKeys } from "@/lib/services/api-keys";
import {
  appendFlowStep,
  createFlow,
  deleteFlow,
  deleteFlowStep,
  getFlowAnalytics,
  getFlowWithSteps,
  listFlowsByProject,
  replaceFlowSteps,
  updateFlow,
  updateFlowStep,
  type StepDraft,
} from "@/lib/services/flows";
import { generateFlowTour } from "@/lib/services/generate-ai";
import { ingestEventBatch } from "@/lib/services/ingestion";
import { createProject, deleteProject, getProject, updateProject } from "@/lib/services/projects";
import { buildWidgetConfigResponse } from "@/lib/widget-config";
import { getPublicProject, loadWidgetConfig } from "@/lib/services/widget";
import {
  createWorkspace,
  ensureDefaultWorkspace,
  getWorkspace,
  getWorkspaceProjects,
  updateWorkspace,
} from "@/lib/services/workspaces";

const migrationsDir = fileURLToPath(new URL("../../../packages/db/migrations", import.meta.url));
const ENCRYPTION_KEY = "test-encryption-key-0123456789abcdef";
const HASH_SALT = "test-user-hash-salt-0123456789";

let client: PGlite;
let db: Database;

beforeAll(async () => {
  process.env.API_KEY_ENCRYPTION_KEY = ENCRYPTION_KEY;
  process.env.USER_HASH_SALT = HASH_SALT;
  delete process.env.NEXT_PUBLIC_APP_URL;
  delete process.env.NEXTAUTH_URL;

  client = new PGlite();
  const files = readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await client.exec(readFileSync(join(migrationsDir, file), "utf8"));
  }
  db = drizzle(client, { schema }) as unknown as Database;
});

afterAll(async () => {
  await client.close();
  delete process.env.API_KEY_ENCRYPTION_KEY;
  delete process.env.USER_HASH_SALT;
});

beforeEach(async () => {
  await client.exec("TRUNCATE TABLE workspaces CASCADE");
});

async function createTestProject() {
  const workspace = await createWorkspace(db, { name: "Acme" });
  const project = await createProject(db, {
    workspaceId: workspace.id,
    name: "Acme Analytics",
    allowedOrigins: ["https://app.example.com", "https://*.preview.example.com"],
  });
  if (!project) throw new Error("failed to create test project");
  return { workspace, project };
}

interface FlowOverrides {
  name: string;
  type: FlowType;
  urlPattern: string;
  targetingRules: TargetingRules;
  status: FlowStatus;
}

async function createTestFlow(projectId: string, overrides: Partial<FlowOverrides> = {}) {
  const flow = await createFlow(db, {
    projectId,
    name: overrides.name ?? "Welcome tour",
    type: overrides.type ?? "tour",
    urlPattern: overrides.urlPattern ?? "/demo*",
    targetingRules: overrides.targetingRules ?? {},
    status: overrides.status ?? "published",
  });
  if (!flow) throw new Error("failed to create test flow");
  return flow;
}

function draft(
  overrides: Pick<StepDraft, "cssSelector" | "title"> & Partial<StepDraft>,
): StepDraft {
  return {
    bodyMarkdown: "",
    placement: "bottom",
    triggerNext: "next_btn",
    ...overrides,
  };
}

/** Every table except the five allowed public tables stays empty. */
async function expectFiveTableSchema(): Promise<void> {
  const result = await client.query<{ table_name: string }>(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'",
  );
  const names = result.rows.map((row) => row.table_name).sort();
  expect(names).toEqual(["flow_events", "flow_steps", "flows", "projects", "workspaces"]);
}

describe("workspace and project services", () => {
  it("keeps the database to the five allowed tables", async () => {
    await expectFiveTableSchema();
  });

  it("creates, updates, and cascades workspaces and projects", async () => {
    const { workspace, project } = await createTestProject();
    expect(workspace.plan).toBe("free");
    expect(project.publicKey).toMatch(/^pk_[0-9a-f]{24}$/);
    expect(project.allowedOrigins).toEqual(["https://app.example.com", "https://*.preview.example.com"]);

    const renamed = await updateWorkspace(db, workspace.id, { name: "Acme Corp", plan: "pro" });
    expect(renamed?.name).toBe("Acme Corp");
    expect(renamed?.plan).toBe("pro");
    expect((await getWorkspaceProjects(db, workspace.id)).map((p) => p.id)).toEqual([project.id]);

    const updated = await updateProject(db, project.id, {
      name: "Acme App",
      allowedOrigins: ["https://acme.example.com"],
      theme: { primaryColor: "#22c55e", borderRadius: 8 },
    });
    expect(updated?.name).toBe("Acme App");
    expect(updated?.publicKey).toBe(project.publicKey);
    expect(updated?.allowedOrigins).toEqual(["https://acme.example.com"]);
    expect(updated?.themeJson).toMatchObject({
      primaryColor: "#22c55e",
      accentColor: "#f59e0b",
      borderRadius: 8,
    });

    expect(await deleteProject(db, project.id)).toBe(true);
    expect(await getProject(db, project.id)).toBeNull();
    expect(await deleteProject(db, project.id)).toBe(false);
  });

  it("refuses to create a project for a missing workspace", async () => {
    const missing = "00000000-0000-4000-8000-0000000000ff";
    expect(await createProject(db, { workspaceId: missing, name: "Orphan" })).toBeNull();
  });

  it("bootstraps a default workspace and project idempotently", async () => {
    const first = await ensureDefaultWorkspace(db);
    const second = await ensureDefaultWorkspace(db);
    expect(second.workspace.id).toBe(first.workspace.id);
    expect(second.project.id).toBe(first.project.id);
    expect(first.project.publicKey).toMatch(/^pk_/);
    expect(first.project.allowedOrigins).toContain(getAppUrl());
    expect(await getWorkspace(db, first.workspace.id)).not.toBeNull();
  });
});

describe("flow and step services", () => {
  it("validates project existence and updates flow fields", async () => {
    const { project } = await createTestProject();
    expect(
      await createFlow(db, {
        projectId: "00000000-0000-4000-8100-0000000000ff",
        name: "Missing",
        type: "tour",
        urlPattern: "*",
        targetingRules: {},
        status: "draft",
      }),
    ).toBeNull();

    const flow = await createTestFlow(project.id, { status: "draft" });
    const updated = await updateFlow(db, flow.id, {
      name: "Updated tour",
      status: "published",
      urlPattern: "/dashboard*",
      targetingRules: { all: [{ attribute: "plan", operator: "equals", value: "pro" }] },
    });
    expect(updated).toMatchObject({
      name: "Updated tour",
      status: "published",
      urlPattern: "/dashboard*",
    });
    expect(updated?.targetingRules.all?.[0]?.attribute).toBe("plan");
  });

  it("replaces steps while preserving ids, reordering, and removing rows", async () => {
    const { project } = await createTestProject();
    const flow = await createTestFlow(project.id);

    const first = await replaceFlowSteps(db, flow.id, [
      draft({ cssSelector: "#traffic-chart", title: "Traffic" }),
      draft({ cssSelector: '[data-testid="create-project"]', title: "Create" }),
    ]);
    expect(first?.map((s) => s.orderIndex)).toEqual([0, 1]);
    const [stepA, stepB] = first ?? [];
    if (!stepA || !stepB) throw new Error("steps missing");

    const reordered = await replaceFlowSteps(db, flow.id, [
      draft({ id: stepB.id, cssSelector: stepB.cssSelector, title: "Create (edited)" }),
      draft({ cssSelector: '[data-testid="invite-team"]', title: "Invite" }),
      draft({ id: stepA.id, cssSelector: "#integrations", title: "Integrations" }),
    ]);
    expect(reordered?.map((s) => s.orderIndex)).toEqual([0, 1, 2]);
    expect(reordered?.map((s) => s.title)).toEqual(["Create (edited)", "Invite", "Integrations"]);
    expect(reordered?.[0]?.id).toBe(stepB.id);
    expect(reordered?.[2]?.id).toBe(stepA.id);
    expect(reordered?.[2]?.cssSelector).toBe("#integrations");
    const freshId = reordered?.[1]?.id;
    expect(freshId).toBeTruthy();
    expect(freshId).not.toBe(stepA.id);
    expect(freshId).not.toBe(stepB.id);

    // Re-fetch to confirm persisted order
    const fetched = await getFlowWithSteps(db, flow.id);
    expect(fetched?.steps.map((s) => s.orderIndex)).toEqual([0, 1, 2]);
    expect(fetched?.steps[0]?.id).toBe(stepB.id);

    // Dropping steps removes the rows and compacts indexes
    const compacted = await replaceFlowSteps(db, flow.id, [
      draft({ id: stepA.id, cssSelector: "#integrations", title: "Integrations only" }),
    ]);
    expect(compacted).toHaveLength(1);
    expect(compacted?.[0]).toMatchObject({ id: stepA.id, orderIndex: 0 });

    expect(await replaceFlowSteps(db, "00000000-0000-4000-8200-0000000000ff", [])).toBeNull();
  });

  it("appends, updates, and deletes individual steps with compaction", async () => {
    const { project } = await createTestProject();
    const flow = await createTestFlow(project.id);

    const one = await appendFlowStep(db, flow.id, draft({ cssSelector: "#one", title: "One" }));
    const two = await appendFlowStep(db, flow.id, draft({ cssSelector: "#two", title: "Two" }));
    const three = await appendFlowStep(db, flow.id, draft({ cssSelector: "#three", title: "Three" }));
    expect([one?.orderIndex, two?.orderIndex, three?.orderIndex]).toEqual([0, 1, 2]);
    if (!one || !two || !three) throw new Error("steps missing");

    const updated = await updateFlowStep(db, flow.id, two.id, {
      title: "Two updated",
      placement: "right" satisfies StepPlacement,
      triggerNext: "click" satisfies TriggerNext,
    });
    expect(updated).toMatchObject({ title: "Two updated", placement: "right", triggerNext: "click" });
    expect(await updateFlowStep(db, "00000000-0000-4000-8200-0000000000ff", two.id, { title: "x" })).toBeNull();
    expect(await updateFlowStep(db, flow.id, "00000000-0000-4000-8300-0000000000ff", { title: "x" })).toBeNull();

    expect(await deleteFlowStep(db, flow.id, one.id)).toBe(true);
    expect(await deleteFlowStep(db, flow.id, one.id)).toBe(false);
    const remaining = await getFlowWithSteps(db, flow.id);
    expect(remaining?.steps.map((s) => [s.id, s.orderIndex])).toEqual([
      [two.id, 0],
      [three.id, 1],
    ]);

    expect(await deleteFlow(db, flow.id)).toBe(true);
    expect(await getFlowWithSteps(db, flow.id)).toBeNull();
    const orphans = await db.select().from(flowSteps).where(eq(flowSteps.flowId, flow.id));
    expect(orphans).toHaveLength(0);
  });

  it("lists flows with steps grouped by project", async () => {
    const { project } = await createTestProject();
    const flow = await createTestFlow(project.id, { name: "Flow A" });
    await replaceFlowSteps(db, flow.id, [draft({ cssSelector: "#one", title: "One" })]);
    const listed = await listFlowsByProject(db, project.id);
    expect(listed).toHaveLength(1);
    expect(listed[0]?.steps).toHaveLength(1);
  });
});

describe("widget config service", () => {
  it("returns only published flows matching URL and targeting, with ordered steps", async () => {
    const { project } = await createTestProject();
    const tour = await createTestFlow(project.id, { name: "Welcome tour", urlPattern: "/demo*", type: "tour" });
    await replaceFlowSteps(db, tour.id, [
      draft({ cssSelector: '[data-testid="page-header"]', title: "Header", triggerNext: "next_btn" }),
      draft({ cssSelector: '[data-testid="create-project"]', title: "Create", triggerNext: "click" }),
    ]);
    await createTestFlow(project.id, { name: "Draft tour", urlPattern: "/demo*", status: "draft" });

    const tooltip = await createTestFlow(project.id, {
      name: "Export tooltip",
      type: "tooltip",
      urlPattern: "*tooltip=1*",
      targetingRules: { all: [{ attribute: "plan", operator: "in", value: ["pro", "enterprise"] }] },
    });
    await replaceFlowSteps(db, tooltip.id, [
      draft({ cssSelector: '[data-testid="export-report"]', title: "Export" }),
    ]);

    const base = await loadWidgetConfig(db, {
      key: project.publicKey,
      url: "https://app.example.com/demo?og_preview=1",
      traits: {},
    });
    expect(base?.config.apiVersion).toBe(1);
    expect(base?.config.project.publicKey).toBe(project.publicKey);
    expect(base?.config.project.theme.primaryColor).toBe("#10b981");
    expect(base?.config.flows.map((flow) => flow.name)).toEqual(["Welcome tour"]);
    expect(base?.config.flows[0]?.steps.map((step) => step.orderIndex)).toEqual([0, 1]);
    expect(base?.config.flows[0]?.steps.map((step) => step.triggerNext)).toEqual(["next_btn", "click"]);

    const withTrait = await loadWidgetConfig(db, {
      key: project.publicKey,
      url: "https://app.example.com/demo?tooltip=1",
      traits: { plan: "pro" },
    });
    expect(withTrait?.config.flows.map((flow) => flow.name)).toEqual(["Welcome tour", "Export tooltip"]);

    const withoutTrait = await loadWidgetConfig(db, {
      key: project.publicKey,
      url: "https://app.example.com/demo?tooltip=1",
      traits: { plan: "free" },
    });
    expect(withoutTrait?.config.flows.map((flow) => flow.name)).toEqual(["Welcome tour"]);

    const otherPage = await loadWidgetConfig(db, {
      key: project.publicKey,
      url: "https://app.example.com/pricing",
      traits: { plan: "pro" },
    });
    expect(otherPage?.config.flows).toEqual([]);

    expect(
      await loadWidgetConfig(db, { key: "pk_missing", url: "https://app.example.com/demo", traits: {} }),
    ).toBeNull();

    const publicProject = await getPublicProject(db, project.publicKey);
    expect(publicProject?.allowedOrigins).toEqual(["https://app.example.com", "https://*.preview.example.com"]);
  });

  it("sorts unsorted steps in the pure config builder", () => {
    const config = buildWidgetConfigResponse(
      { name: "Demo", publicKey: "pk_demo", themeJson: null },
      [
        {
          id: "flow-1",
          projectId: "project-1",
          name: "Tour",
          type: "tour",
          urlPattern: "*",
          targetingRules: {},
          status: "published",
          steps: [
            {
              id: "step-b",
              flowId: "flow-1",
              orderIndex: 1,
              cssSelector: "#b",
              title: "B",
              bodyMarkdown: "",
              placement: "bottom",
              triggerNext: "next_btn",
            },
            {
              id: "step-a",
              flowId: "flow-1",
              orderIndex: 0,
              cssSelector: "#a",
              title: "A",
              bodyMarkdown: "",
              placement: "top",
              triggerNext: "click",
            },
          ],
        },
      ],
      { url: "https://app.example.com/", traits: {} },
    );
    expect(config.flows[0]?.steps.map((step) => step.id)).toEqual(["step-a", "step-b"]);
  });
});

describe("event ingestion service", () => {
  it("hashes end-user identifiers before SQL and rejects foreign events", async () => {
    const { project } = await createTestProject();
    const flow = await createTestFlow(project.id);
    const steps = await replaceFlowSteps(db, flow.id, [
      draft({ cssSelector: "#one", title: "One" }),
      draft({ cssSelector: "#two", title: "Two" }),
    ]);
    const step1 = steps?.[0]?.id;
    const step2 = steps?.[1]?.id;
    if (!step1 || !step2) throw new Error("steps missing");

    const otherFlow = await createTestFlow(project.id, { name: "Other flow" });
    const foreignStep = (await replaceFlowSteps(db, otherFlow.id, [draft({ cssSelector: "#x", title: "X" })]))?.[0]?.id;

    const rawUser = "person+secret@example.com";
    const batch: EventBatchInput = {
      key: project.publicKey,
      endUserId: rawUser,
      events: [
        { flowId: flow.id, stepId: step1, eventType: "impression" },
        { flowId: flow.id, stepId: step1, eventType: "step_completed" },
        { flowId: flow.id, stepId: step2, eventType: "impression" },
        { flowId: flow.id, eventType: "dismissed" },
        { flowId: flow.id, eventType: "completed" },
        { flowId: flow.id, stepId: "00000000-0000-4000-8300-0000000000ff", eventType: "impression" },
        { flowId: flow.id, eventType: "impression" },
        { flowId: flow.id, stepId: foreignStep, eventType: "impression" },
        {
          flowId: "00000000-0000-4000-8200-0000000000ff",
          stepId: step1,
          eventType: "impression",
        },
      ],
    };

    const result = await ingestEventBatch(db, batch);
    expect(result).toEqual({ ok: true, accepted: 5, rejected: 4 });

    const rows = await db.select().from(flowEvents);
    expect(rows).toHaveLength(5);
    const expectedHash = hashEndUserId(rawUser);
    expect(expectedHash).toMatch(/^u_[0-9a-f]{32}$/);
    for (const row of rows) {
      expect(row.endUserId).toBe(expectedHash);
      expect(isHashedEndUserId(row.endUserId)).toBe(true);
      expect(row.endUserId).not.toContain("example.com");
    }
    const dismissed = rows.find((row) => row.eventType === "dismissed");
    const completed = rows.find((row) => row.eventType === "completed");
    expect(dismissed?.stepId).toBeNull();
    expect(completed?.stepId).toBeNull();
    expect(rows.filter((row) => row.eventType === "impression")).toHaveLength(2);
  });

  it("uses anonId when endUserId is absent, honors salt overrides, and rejects bad keys", async () => {
    const { project } = await createTestProject();
    const flow = await createTestFlow(project.id);
    const step = (await replaceFlowSteps(db, flow.id, [draft({ cssSelector: "#one", title: "One" })]))?.[0];
    if (!step) throw new Error("step missing");

    const anonBatch: EventBatchInput = {
      key: project.publicKey,
      anonId: "anon-123",
      events: [{ flowId: flow.id, stepId: step.id, eventType: "impression" }],
    };
    expect(await ingestEventBatch(db, anonBatch)).toMatchObject({ ok: true, accepted: 1 });
    const afterAnon = await db.select().from(flowEvents);
    expect(afterAnon[0]?.endUserId).toBe(hashEndUserId("anon-123"));

    // Explicit endUserId wins over anonId
    await ingestEventBatch(db, { ...anonBatch, endUserId: "real-user" });
    const afterPrecedence = await db.select().from(flowEvents);
    expect(afterPrecedence.some((row) => row.endUserId === hashEndUserId("real-user"))).toBe(true);

    // Salt override produces a different digest
    await ingestEventBatch(db, anonBatch, "different-salt-0123456789");
    const afterSalt = await db.select().from(flowEvents);
    expect(afterSalt.some((row) => row.endUserId === hashEndUserId("anon-123", "different-salt-0123456789"))).toBe(true);

    // No identifier -> nothing accepted
    const anonymous: EventBatchInput = { key: project.publicKey, events: anonBatch.events };
    expect(await ingestEventBatch(db, anonymous)).toEqual({ ok: true, accepted: 0, rejected: 1 });

    expect(await ingestEventBatch(db, { ...anonBatch, key: "pk_unknown" })).toEqual({
      ok: false,
      reason: "UNKNOWN_KEY",
    });
  });
});

describe("analytics service", () => {
  it("aggregates funnel, drop-off, completion, and day filtering", async () => {
    const { project } = await createTestProject();
    const flow = await createTestFlow(project.id, { name: "Analytics flow" });
    const otherFlow = await createTestFlow(project.id, { name: "Other" });
    const steps = await replaceFlowSteps(db, flow.id, [
      draft({ cssSelector: "#one", title: "One" }),
      draft({ cssSelector: "#two", title: "Two" }),
      draft({ cssSelector: "#three", title: "Three" }),
    ]);
    const [s1, s2, s3] = steps ?? [];
    if (!s1 || !s2 || !s3) throw new Error("steps missing");

    const u1 = hashEndUserId("u1");
    const u2 = hashEndUserId("u2");
    const u3 = hashEndUserId("u3");
    const u4 = hashEndUserId("u4");
    const u5 = hashEndUserId("u5");

    await db.insert(flowEvents).values([
      { flowId: flow.id, stepId: s1.id, endUserId: u1, eventType: "impression" },
      { flowId: flow.id, stepId: s1.id, endUserId: u1, eventType: "step_completed" },
      { flowId: flow.id, stepId: s2.id, endUserId: u1, eventType: "impression" },
      { flowId: flow.id, stepId: s2.id, endUserId: u1, eventType: "step_completed" },
      { flowId: flow.id, stepId: s3.id, endUserId: u1, eventType: "impression" },
      { flowId: flow.id, stepId: s3.id, endUserId: u1, eventType: "step_completed" },
      { flowId: flow.id, stepId: null, endUserId: u1, eventType: "completed" },

      { flowId: flow.id, stepId: s1.id, endUserId: u2, eventType: "impression" },
      { flowId: flow.id, stepId: s1.id, endUserId: u2, eventType: "step_completed" },
      { flowId: flow.id, stepId: s2.id, endUserId: u2, eventType: "impression" },

      { flowId: flow.id, stepId: s1.id, endUserId: u3, eventType: "impression" },
      { flowId: flow.id, stepId: s1.id, endUserId: u3, eventType: "step_completed" },

      { flowId: flow.id, stepId: s1.id, endUserId: u4, eventType: "impression" },
      { flowId: flow.id, stepId: null, endUserId: u4, eventType: "dismissed" },

      // Older than 30 days, should be excluded when days=30
      {
        flowId: flow.id,
        stepId: s1.id,
        endUserId: u5,
        eventType: "impression",
        createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000),
      },
      // Another flow's events never leak in
      { flowId: otherFlow.id, stepId: null, endUserId: u1, eventType: "completed" },
    ]);

    const recent = await getFlowAnalytics(db, flow.id, { days: 30 });
    if (!recent) throw new Error("analytics missing");
    expect(recent.flow).toMatchObject({ id: flow.id, name: "Analytics flow" });
    expect(recent.analytics.startedUsers).toBe(4);
    expect(recent.analytics.uniqueUsers).toBe(4);
    expect(recent.analytics.completedUsers).toBe(1);
    expect(recent.analytics.completionRate).toBe(25);
    expect(recent.analytics.totalEvents).toBe(14);
    expect(recent.analytics.totalImpressions).toBe(7);
    expect(recent.analytics.totalStepCompletions).toBe(5);
    expect(recent.analytics.averageStepsPerStartedUser).toBe(1.3);

    const rows = recent.analytics.steps;
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ stepId: s1.id, impressions: 4, completions: 3, dropOffs: 1, dropOffRate: 25, reachedUsers: 4 });
    expect(rows[1]).toMatchObject({ stepId: s2.id, impressions: 2, completions: 1, dropOffs: 1, dropOffRate: 50, reachedUsers: 2 });
    expect(rows[2]).toMatchObject({ stepId: s3.id, impressions: 1, completions: 1, dropOffs: 0, reachedUsers: 1 });

    expect(recent.analytics.funnel.map((point) => point.kind)).toEqual([
      "start",
      "step",
      "step",
      "step",
      "complete",
    ]);
    expect(recent.analytics.funnel.map((point) => point.users)).toEqual([4, 4, 2, 1, 1]);
    expect(recent.finalStepConversion).toBe(100);
    expect(recent.analytics.daily).toHaveLength(1);
    expect(recent.analytics.daily[0]).toMatchObject({ impressions: 7, stepCompletions: 5, completions: 1 });

    // Without a day cutoff, the 60-day-old impression counts too.
    const allTime = await getFlowAnalytics(db, flow.id);
    expect(allTime?.analytics.startedUsers).toBe(5);
    expect(allTime?.analytics.totalEvents).toBe(15);

    expect(await getFlowAnalytics(db, "00000000-0000-4000-8200-0000000000ff")).toBeNull();
  });
});

describe("BYOK key service", () => {
  it("stores keys encrypted and returns only masked hints", async () => {
    const workspace = await createWorkspace(db, { name: "Keys workspace" });
    const initial = await getWorkspaceKeyStatus(db, workspace.id);
    expect(initial).toMatchObject({ configured: [], defaultProvider: null });
    expect(initial?.providers).toEqual(["openai", "anthropic", "google"]);

    const openaiKey = "sk-test-secret-openai-key-1234";
    const anthropicKey = "sk-ant-secret-anthropic-5678";
    const status = await updateWorkspaceKeys(db, workspace.id, {
      keys: { openai: openaiKey, anthropic: anthropicKey },
      defaultProvider: "openai",
    });
    expect(status?.configured).toEqual([
      { provider: "openai", masked: "••••••••1234" },
      { provider: "anthropic", masked: "••••••••5678" },
    ]);
    expect(status?.defaultProvider).toBe("openai");
    const serialized = JSON.stringify(status);
    expect(serialized).not.toContain(openaiKey);
    expect(serialized).not.toContain(anthropicKey);

    const [row] = await db
      .select({ apiKeysEncrypted: workspaces.apiKeysEncrypted })
      .from(workspaces)
      .where(eq(workspaces.id, workspace.id))
      .limit(1);
    expect(row?.apiKeysEncrypted).toMatch(/^v1\./);
    expect(row?.apiKeysEncrypted).not.toContain(openaiKey);
    expect(row?.apiKeysEncrypted).not.toContain("openai");

    // Clearing the default provider's key removes the default too.
    const afterRemove = await updateWorkspaceKeys(db, workspace.id, { keys: { openai: "" } });
    expect(afterRemove?.configured).toEqual([{ provider: "anthropic", masked: "••••••••5678" }]);
    expect(afterRemove?.defaultProvider).toBe("anthropic");

    const afterClear = await updateWorkspaceKeys(db, workspace.id, {
      clear: ["anthropic"],
      defaultProvider: null,
    });
    expect(afterClear?.configured).toEqual([]);
    expect(afterClear?.defaultProvider).toBeNull();

    expect(await updateWorkspaceKeys(db, "00000000-0000-4000-8000-0000000000ff", { clear: ["openai"] })).toBeNull();
  });

  it("fails safely when encryption is unavailable or ciphertext is unreadable", async () => {
    const workspace = await createWorkspace(db, { name: "Encryption workspace" });
    const cached = process.env.API_KEY_ENCRYPTION_KEY;
    delete process.env.API_KEY_ENCRYPTION_KEY;
    try {
      await expect(
        updateWorkspaceKeys(db, workspace.id, { keys: { openai: "sk-valid-key-12345678" } }),
      ).rejects.toMatchObject({ status: 503, code: "ENCRYPTION_UNAVAILABLE" });
    } finally {
      process.env.API_KEY_ENCRYPTION_KEY = cached;
    }

    await db.update(workspaces).set({ apiKeysEncrypted: "v1.bad.bad.bad" }).where(eq(workspaces.id, workspace.id));
    await expect(getWorkspaceKeyStatus(db, workspace.id)).rejects.toMatchObject({
      status: 500,
      code: "KEYS_UNREADABLE",
    });
    // Re-saving recovers from unreadable ciphertext.
    const recovered = await updateWorkspaceKeys(db, workspace.id, {
      keys: { google: "AIza-test-google-key-9876" },
    });
    expect(recovered?.configured).toEqual([{ provider: "google", masked: "••••••••9876" }]);
  });
});

describe("generateFlowTour service", () => {
  type TourGenerator = NonNullable<Parameters<typeof generateFlowTour>[2]>;

  const fakeResult = {
    steps: [
      {
        cssSelector: '[data-testid="create-project"]',
        title: "Create a project",
        bodyMarkdown: "Click **New project**.",
        placement: "bottom" as const,
        triggerNext: "click" as const,
      },
      {
        cssSelector: "#traffic-chart",
        title: "Review traffic",
        bodyMarkdown: "",
        placement: "right" as const,
        triggerNext: "next_btn" as const,
      },
    ],
    source: "ai" as const,
    warnings: [] as string[],
    provider: "openai" as const,
    model: "gpt-4.1-mini",
    sanitized: {
      inputBytes: 128,
      outputBytes: 120,
      elements: 2,
      removedElements: 0,
      redactions: 0,
      truncated: false,
    },
  };

  it("passes decrypted keys to generation, saves steps, and can skip saving", async () => {
    const { workspace, project } = await createTestProject();
    await updateWorkspaceKeys(db, workspace.id, {
      keys: { openai: "sk-test-openai-key-12345678" },
      defaultProvider: "openai",
    });
    const flow = await createTestFlow(project.id);
    await replaceFlowSteps(db, flow.id, [draft({ cssSelector: "#old", title: "Old step" })]);

    const calls: Parameters<typeof generateTour>[0][] = [];
    const generate: TourGenerator = async (input) => {
      calls.push(input);
      return fakeResult;
    };

    const result = await generateFlowTour(
      db,
      { flowId: flow.id, snapshotHtml: "<main></main>", goal: "Get users started", maxSteps: 4 },
      generate,
    );
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      snapshotHtml: "<main></main>",
      goal: "Get users started",
      maxSteps: 4,
      pageUrl: `${getAppUrl()}/demo`,
      keys: { openai: "sk-test-openai-key-12345678", defaultProvider: "openai" },
    });
    expect(result.applied).toBe(true);
    expect(result.source).toBe("ai");
    expect(result.provider).toBe("openai");
    expect(result.model).toBe("gpt-4.1-mini");
    expect(result.steps.map((step) => step.orderIndex)).toEqual([0, 1]);
    expect(result.steps.map((step) => step.title)).toEqual(["Create a project", "Review traffic"]);
    expect(result.generated).toHaveLength(2);
    expect(JSON.stringify(result)).not.toContain("sk-test-openai-key-12345678");

    const stored = await getFlowWithSteps(db, flow.id);
    expect(stored?.steps.map((step) => step.cssSelector)).toEqual([
      '[data-testid="create-project"]',
      "#traffic-chart",
    ]);

    // apply: false computes steps without overwriting the flow.
    const preview = await generateFlowTour(
      db,
      {
        flowId: flow.id,
        snapshotHtml: "<main></main>",
        pageUrl: "https://app.example.com/pricing",
        provider: "openai",
        apply: false,
      },
      generate,
    );
    expect(preview.applied).toBe(false);
    expect(preview.steps).toEqual([]);
    expect(preview.generated).toHaveLength(2);
    expect(calls[1]?.pageUrl).toBe("https://app.example.com/pricing");
    const unchanged = await getFlowWithSteps(db, flow.id);
    expect(unchanged?.steps.map((step) => step.title)).toEqual(["Create a project", "Review traffic"]);
  });

  it("maps AI builder failures to stable HTTP errors", async () => {
    const { project } = await createTestProject();
    const flow = await createTestFlow(project.id);
    const cases: [AiGenerationError["code"], number][] = [
      ["NO_API_KEY", 409],
      ["UNSUPPORTED_PROVIDER", 400],
      ["EMPTY_SNAPSHOT", 422],
      ["NO_SAFE_STEPS", 422],
      ["GENERATION_FAILED", 502],
    ];
    for (const [code, status] of cases) {
      const failing: TourGenerator = async () => {
        throw new AiGenerationError(code, `failure: ${code}`);
      };
      await expect(
        generateFlowTour(db, { flowId: flow.id, snapshotHtml: "<main></main>" }, failing),
      ).rejects.toMatchObject({ status, code, message: `failure: ${code}` });
    }

    let called = false;
    const guard: TourGenerator = async () => {
      called = true;
      return fakeResult;
    };
    await expect(
      generateFlowTour(db, { flowId: "00000000-0000-4000-8200-0000000000ff", snapshotHtml: "<main></main>" }, guard),
    ).rejects.toMatchObject({ status: 404, code: "FLOW_NOT_FOUND" });
    expect(called).toBe(false);
  });

  it("runs the real sanitize → safe-step pipeline end to end with a stub completion", async () => {
    const { workspace, project } = await createTestProject();
    await updateWorkspaceKeys(db, workspace.id, {
      keys: { openai: "sk-fake-but-valid-12345678" },
      defaultProvider: "openai",
    });
    const flow = await createTestFlow(project.id);

    const snapshot = `<html><body><main>
      <button data-testid="create-project">Create project</button>
      <section id="traffic-chart">Traffic</section>
      <script>alert("xss")</script>
    </main></body></html>`;
    let capturedPrompt = "";
    const generator: TourGenerator = (input) =>
      generateTour({
        ...input,
        complete: async ({ prompt }) => {
          capturedPrompt = prompt;
          return {
            steps: [
              {
                cssSelector: '[data-testid="create-project"]',
                title: "Create your first project",
                bodyMarkdown: "Click **Create project**.",
                placement: "bottom",
                triggerNext: "click",
              },
              {
                cssSelector: "script",
                title: "Inspect script internals",
                bodyMarkdown: "This selector is unsafe and must be replaced.",
                placement: "left",
                triggerNext: "next_btn",
              },
            ],
          };
        },
      });

    const result = await generateFlowTour(
      db,
      { flowId: flow.id, snapshotHtml: snapshot, goal: "Create a project and check traffic" },
      generator,
    );

    expect(result.provider).toBe("openai");
    expect(result.source).toBe("ai");
    expect(result.warnings.some((warning) => warning.includes("Replaced invalid selector"))).toBe(true);
    expect(result.steps.length).toBeGreaterThanOrEqual(1);
    expect(result.steps[0]?.cssSelector).toBe('[data-testid="create-project"]');
    for (const step of result.steps) {
      expect(isSafeSelector(step.cssSelector)).toBe(true);
      expect(step.cssSelector).not.toBe("script");
    }
    // Snapshot shown to the model is sanitized: scripts never reach the prompt.
    expect(capturedPrompt).toContain("<sanitized_snapshot>");
    expect(capturedPrompt).not.toContain("<script");
    expect(capturedPrompt).not.toContain("alert(");
    expect(capturedPrompt).toContain("data-testid");
  });
});
