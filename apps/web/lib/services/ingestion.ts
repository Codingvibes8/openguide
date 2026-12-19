import { eq, inArray } from "drizzle-orm";
import { flowEvents, flowSteps, flows, projects, type Database } from "@openguide/db";
import { prepareFlowEvents, resolveRawUserId, type EventBatchInput, type ProjectFlowIndexEntry } from "../ingestion";

export type IngestResult =
  | { ok: false; reason: "UNKNOWN_KEY" }
  | { ok: true; accepted: number; rejected: number };

/**
 * Validate and persist a widget event batch. The raw end-user identifier is
 * hashed with HMAC-SHA256 before any SQL runs; only the digest is inserted.
 */
export async function ingestEventBatch(
  db: Database,
  batch: EventBatchInput,
  salt?: string,
): Promise<IngestResult> {
  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.publicKey, batch.key))
    .limit(1);
  if (!project) return { ok: false, reason: "UNKNOWN_KEY" };

  const flowRows = await db.select({ id: flows.id }).from(flows).where(eq(flows.projectId, project.id));
  const flowIds = flowRows.map((flow) => flow.id);

  const stepRows =
    flowIds.length > 0
      ? await db
          .select({ id: flowSteps.id, flowId: flowSteps.flowId })
          .from(flowSteps)
          .where(inArray(flowSteps.flowId, flowIds))
      : [];

  const stepsByFlow = new Map<string, Set<string>>();
  for (const step of stepRows) {
    let set = stepsByFlow.get(step.flowId);
    if (!set) {
      set = new Set<string>();
      stepsByFlow.set(step.flowId, set);
    }
    set.add(step.id);
  }

  const index: ProjectFlowIndexEntry[] = flowIds.map((id) => ({
    id,
    stepIds: stepsByFlow.get(id) ?? new Set<string>(),
  }));

  const rawUserId = resolveRawUserId(batch);
  const { rows, rejected } = prepareFlowEvents({
    flows: index,
    events: batch.events,
    rawUserId,
    salt,
  });

  if (rows.length > 0) {
    await db.insert(flowEvents).values(rows);
  }
  return { ok: true, accepted: rows.length, rejected };
}
