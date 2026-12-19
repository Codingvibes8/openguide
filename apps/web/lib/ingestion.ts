import { z } from "zod";
import { hashEndUserId } from "@openguide/db/events";
import { EVENT_TYPES, type EventType } from "@openguide/db/types";

export const MAX_EVENTS_PER_BATCH = 100;

export const eventBatchSchema = z.object({
  key: z.string().trim().min(1).max(120),
  endUserId: z.string().trim().min(1).max(256).optional(),
  anonId: z.string().trim().min(1).max(128).optional(),
  events: z
    .array(
      z.object({
        flowId: z.string().uuid(),
        stepId: z.string().uuid().nullable().optional(),
        eventType: z.enum(EVENT_TYPES),
      }),
    )
    .min(1)
    .max(MAX_EVENTS_PER_BATCH),
});

export type EventBatchInput = z.infer<typeof eventBatchSchema>;

export interface ProjectFlowIndexEntry {
  id: string;
  stepIds: ReadonlySet<string>;
}

export interface PreparedFlowEvent {
  flowId: string;
  stepId: string | null;
  /** Always an HMAC digest (`u_<32 hex>`), never a raw identifier. */
  endUserId: string;
  eventType: EventType;
}

/** Pick the raw visitor identifier to hash. Never persisted or logged. */
export function resolveRawUserId(input: { endUserId?: string | null; anonId?: string | null }): string | null {
  const raw = input.endUserId?.trim() || input.anonId?.trim() || "";
  if (!raw) return null;
  return raw.slice(0, 256);
}

export interface PrepareFlowEventsInput {
  /** Flows belonging to the project that owns the public key. */
  flows: readonly ProjectFlowIndexEntry[];
  events: EventBatchInput["events"];
  /** Raw visitor identifier — hashed with `hashEndUserId` before returning. */
  rawUserId: string | null;
  /** Optional salt override (defaults to USER_HASH_SALT). */
  salt?: string;
}

export interface PrepareFlowEventsResult {
  rows: PreparedFlowEvent[];
  rejected: number;
}

/**
 * Validate an event batch against the project's flows and steps, then hash
 * the end-user identifier. Events referencing another project's flow, an
 * unknown step, or a missing step for impression/step_completed are rejected.
 */
export function prepareFlowEvents(input: PrepareFlowEventsInput): PrepareFlowEventsResult {
  const total = input.events.length;
  if (!input.rawUserId) return { rows: [], rejected: total };

  const hashedUserId = hashEndUserId(input.rawUserId, input.salt);
  const flowIndex = new Map(input.flows.map((flow) => [flow.id, flow]));
  const rows: PreparedFlowEvent[] = [];
  let rejected = 0;

  for (const event of input.events) {
    const flow = flowIndex.get(event.flowId);
    if (!flow) {
      rejected += 1;
      continue;
    }
    const stepId = event.stepId ?? null;
    if (stepId !== null && !flow.stepIds.has(stepId)) {
      rejected += 1;
      continue;
    }
    const needsStep = event.eventType === "impression" || event.eventType === "step_completed";
    if (needsStep && stepId === null) {
      rejected += 1;
      continue;
    }
    rows.push({
      flowId: event.flowId,
      stepId,
      endUserId: hashedUserId,
      eventType: event.eventType,
    });
  }

  return { rows, rejected };
}
