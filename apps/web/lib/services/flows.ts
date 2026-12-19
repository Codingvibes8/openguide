import { and, eq, gte, inArray } from "drizzle-orm";
import {
  flowEvents,
  flowSteps,
  flows,
  projects,
  type Database,
  type Flow,
  type FlowStep,
  type NewFlow,
} from "@openguide/db";
import { aggregateFlowAnalytics, finalStepConversion } from "@openguide/db/analytics";
import type { FlowAnalytics, FlowStatus, FlowType, StepPlacement, TargetingRules, TriggerNext } from "@openguide/db/types";

export type FlowWithSteps = Flow & { steps: FlowStep[] };

export interface CreateFlowInput {
  projectId: string;
  name: string;
  type: FlowType;
  urlPattern: string;
  targetingRules: TargetingRules;
  status: FlowStatus;
}

export interface UpdateFlowInput {
  name?: string;
  type?: FlowType;
  urlPattern?: string;
  targetingRules?: TargetingRules;
  status?: FlowStatus;
}

export interface StepDraft {
  /** Existing step id to keep/update; omit to create a new step. */
  id?: string;
  cssSelector: string;
  title: string;
  bodyMarkdown: string;
  placement: StepPlacement;
  triggerNext: TriggerNext;
}

export interface UpdateStepInput {
  cssSelector?: string;
  title?: string;
  bodyMarkdown?: string;
  placement?: StepPlacement;
  triggerNext?: TriggerNext;
}

async function stepsForFlows(db: Database, flowIds: string[]): Promise<Map<string, FlowStep[]>> {
  const grouped = new Map<string, FlowStep[]>();
  if (flowIds.length === 0) return grouped;
  const rows = await db
    .select()
    .from(flowSteps)
    .where(inArray(flowSteps.flowId, flowIds))
    .orderBy(flowSteps.orderIndex);
  for (const step of rows) {
    const list = grouped.get(step.flowId);
    if (list) list.push(step);
    else grouped.set(step.flowId, [step]);
  }
  return grouped;
}

export async function listFlowsByProject(db: Database, projectId: string): Promise<FlowWithSteps[]> {
  const flowRows = await db.select().from(flows).where(eq(flows.projectId, projectId)).orderBy(flows.createdAt);
  const steps = await stepsForFlows(
    db,
    flowRows.map((flow) => flow.id),
  );
  return flowRows.map((flow) => ({ ...flow, steps: steps.get(flow.id) ?? [] }));
}

export async function getFlowWithSteps(db: Database, flowId: string): Promise<FlowWithSteps | null> {
  const [flow] = await db.select().from(flows).where(eq(flows.id, flowId)).limit(1);
  if (!flow) return null;
  const steps = await db
    .select()
    .from(flowSteps)
    .where(eq(flowSteps.flowId, flowId))
    .orderBy(flowSteps.orderIndex);
  return { ...flow, steps };
}

export async function createFlow(db: Database, input: CreateFlowInput): Promise<Flow | null> {
  // Ensure the owning project exists (the FK would also reject, but a clean
  // null lets the route answer 404 instead of a 500).
  const project = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.id, input.projectId))
    .limit(1);
  if (!project[0]) return null;
  const [row] = await db
    .insert(flows)
    .values({
      projectId: input.projectId,
      name: input.name,
      type: input.type,
      urlPattern: input.urlPattern,
      targetingRules: input.targetingRules,
      status: input.status,
    })
    .returning();
  return row ?? null;
}

export async function updateFlow(
  db: Database,
  flowId: string,
  patch: UpdateFlowInput,
): Promise<Flow | null> {
  const updates: Partial<NewFlow> = { updatedAt: new Date() };
  if (patch.name !== undefined) updates.name = patch.name;
  if (patch.type !== undefined) updates.type = patch.type;
  if (patch.urlPattern !== undefined) updates.urlPattern = patch.urlPattern;
  if (patch.targetingRules !== undefined) updates.targetingRules = patch.targetingRules;
  if (patch.status !== undefined) updates.status = patch.status;
  const [row] = await db.update(flows).set(updates).where(eq(flows.id, flowId)).returning();
  return row ?? null;
}

export async function deleteFlow(db: Database, flowId: string): Promise<boolean> {
  const rows = await db.delete(flows).where(eq(flows.id, flowId)).returning({ id: flows.id });
  return rows.length > 0;
}

/**
 * Replace a flow's steps atomically while preserving ids of steps that carry
 * one (so historical flow_events keep their step association).
 *
 * Unique (flow_id, order_index) handling: kept rows are first parked on
 * unique negative indexes, removed rows are deleted, brand-new rows are
 * inserted directly at their final indexes, then kept rows are moved to their
 * final indexes.
 */
export async function replaceFlowSteps(
  db: Database,
  flowId: string,
  drafts: readonly StepDraft[],
): Promise<FlowStep[] | null> {
  return db.transaction(async (tx) => {
    const [flow] = await tx.select({ id: flows.id }).from(flows).where(eq(flows.id, flowId)).limit(1);
    if (!flow) return null;

    const existing = await tx.select().from(flowSteps).where(eq(flowSteps.flowId, flowId));
    const existingIds = new Set(existing.map((step) => step.id));

    // Decide which incoming drafts keep an existing id (first occurrence wins).
    const claimed = new Set<string>();
    const normalized = drafts.map((draft, index) => {
      const keepId = draft.id && existingIds.has(draft.id) && !claimed.has(draft.id) ? draft.id : undefined;
      if (keepId) claimed.add(keepId);
      return { draft, index, keepId };
    });

    const removedIds = existing.filter((step) => !claimed.has(step.id)).map((step) => step.id);
    if (removedIds.length > 0) {
      await tx.delete(flowSteps).where(inArray(flowSteps.id, removedIds));
    }

    // Park kept rows on unique negative indexes and apply their new field values.
    for (const item of normalized) {
      if (!item.keepId) continue;
      await tx
        .update(flowSteps)
        .set({
          cssSelector: item.draft.cssSelector,
          title: item.draft.title,
          bodyMarkdown: item.draft.bodyMarkdown,
          placement: item.draft.placement,
          triggerNext: item.draft.triggerNext,
          orderIndex: -(item.index + 1),
          updatedAt: new Date(),
        })
        .where(eq(flowSteps.id, item.keepId));
    }

    // Insert new rows directly at their final indexes (all non-negative slots
    // are free now: kept rows are negative and removed rows are gone).
    const fresh = normalized.filter((item) => !item.keepId);
    if (fresh.length > 0) {
      await tx.insert(flowSteps).values(
        fresh.map((item) => ({
          flowId,
          orderIndex: item.index,
          cssSelector: item.draft.cssSelector,
          title: item.draft.title,
          bodyMarkdown: item.draft.bodyMarkdown,
          placement: item.draft.placement,
          triggerNext: item.draft.triggerNext,
        })),
      );
    }

    // Move kept rows to their final indexes.
    for (const item of normalized) {
      if (!item.keepId) continue;
      await tx
        .update(flowSteps)
        .set({ orderIndex: item.index })
        .where(eq(flowSteps.id, item.keepId));
    }

    return tx
      .select()
      .from(flowSteps)
      .where(eq(flowSteps.flowId, flowId))
      .orderBy(flowSteps.orderIndex);
  });
}

export async function appendFlowStep(
  db: Database,
  flowId: string,
  draft: Omit<StepDraft, "id">,
): Promise<FlowStep | null> {
  return db.transaction(async (tx) => {
    const [flow] = await tx.select({ id: flows.id }).from(flows).where(eq(flows.id, flowId)).limit(1);
    if (!flow) return null;
    const existing = await tx
      .select({ id: flowSteps.id })
      .from(flowSteps)
      .where(eq(flowSteps.flowId, flowId));
    const [row] = await tx
      .insert(flowSteps)
      .values({
        flowId,
        orderIndex: existing.length,
        cssSelector: draft.cssSelector,
        title: draft.title,
        bodyMarkdown: draft.bodyMarkdown,
        placement: draft.placement,
        triggerNext: draft.triggerNext,
      })
      .returning();
    if (!row) throw new Error("Failed to create step.");
    return row;
  });
}

export async function updateFlowStep(
  db: Database,
  flowId: string,
  stepId: string,
  patch: UpdateStepInput,
): Promise<FlowStep | null> {
  const updates: Partial<Pick<FlowStep, "cssSelector" | "title" | "bodyMarkdown" | "placement" | "triggerNext" | "updatedAt">> = {
    updatedAt: new Date(),
  };
  if (patch.cssSelector !== undefined) updates.cssSelector = patch.cssSelector;
  if (patch.title !== undefined) updates.title = patch.title;
  if (patch.bodyMarkdown !== undefined) updates.bodyMarkdown = patch.bodyMarkdown;
  if (patch.placement !== undefined) updates.placement = patch.placement;
  if (patch.triggerNext !== undefined) updates.triggerNext = patch.triggerNext;
  const [row] = await db
    .update(flowSteps)
    .set(updates)
    .where(and(eq(flowSteps.id, stepId), eq(flowSteps.flowId, flowId)))
    .returning();
  return row ?? null;
}

export async function deleteFlowStep(db: Database, flowId: string, stepId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const deleted = await tx
      .delete(flowSteps)
      .where(and(eq(flowSteps.id, stepId), eq(flowSteps.flowId, flowId)))
      .returning({ id: flowSteps.id });
    if (deleted.length === 0) return false;

    const remaining = await tx
      .select({ id: flowSteps.id, orderIndex: flowSteps.orderIndex })
      .from(flowSteps)
      .where(eq(flowSteps.flowId, flowId))
      .orderBy(flowSteps.orderIndex);

    const needsCompaction = remaining.some((step, index) => step.orderIndex !== index);
    if (needsCompaction) {
      for (const [index, step] of remaining.entries()) {
        if (step.orderIndex === index) continue;
        await tx
          .update(flowSteps)
          .set({ orderIndex: -(index + 1) })
          .where(eq(flowSteps.id, step.id));
      }
      for (const [index, step] of remaining.entries()) {
        if (step.orderIndex === index) continue;
        await tx.update(flowSteps).set({ orderIndex: index }).where(eq(flowSteps.id, step.id));
      }
    }
    return true;
  });
}

export interface FlowAnalyticsResult {
  flow: Pick<Flow, "id" | "projectId" | "name" | "type" | "status">;
  analytics: FlowAnalytics;
  finalStepConversion: number;
}

export async function getFlowAnalytics(
  db: Database,
  flowId: string,
  options: { days?: number } = {},
): Promise<FlowAnalyticsResult | null> {
  const flow = await getFlowWithSteps(db, flowId);
  if (!flow) return null;

  const conditions = [eq(flowEvents.flowId, flowId)];
  if (options.days && options.days > 0) {
    conditions.push(gte(flowEvents.createdAt, new Date(Date.now() - options.days * 24 * 60 * 60 * 1000)));
  }
  const events = await db
    .select({
      flowId: flowEvents.flowId,
      stepId: flowEvents.stepId,
      eventType: flowEvents.eventType,
      endUserId: flowEvents.endUserId,
      createdAt: flowEvents.createdAt,
    })
    .from(flowEvents)
    .where(and(...conditions));

  const analytics = aggregateFlowAnalytics(
    flowId,
    flow.steps.map((step) => ({
      id: step.id,
      orderIndex: step.orderIndex,
      title: step.title,
      cssSelector: step.cssSelector,
    })),
    events,
  );

  return {
    flow: { id: flow.id, projectId: flow.projectId, name: flow.name, type: flow.type, status: flow.status },
    analytics,
    finalStepConversion: finalStepConversion(analytics),
  };
}
