import type {
  AnalyticsEventInput,
  AnalyticsStepInput,
  DailyAnalyticsPoint,
  FlowAnalytics,
  FunnelPoint,
  StepFunnelRow,
} from "./types";

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function percent(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return round1(Math.min(100, Math.max(0, (part / whole) * 100)));
}

function utcDay(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "unknown";
  return date.toISOString().slice(0, 10);
}

/**
 * Pure funnel aggregation. Counts unique hashed users per step, caps reach by
 * the previous step (so charts never slope upward), and computes drop-off.
 */
export function aggregateFlowAnalytics(
  flowId: string,
  steps: readonly AnalyticsStepInput[],
  events: readonly AnalyticsEventInput[],
): FlowAnalytics {
  const scoped = events.filter((event) => event.flowId === flowId);
  const orderedSteps = [...steps].sort((a, b) => a.orderIndex - b.orderIndex);
  const stepIds = new Set(orderedSteps.map((step) => step.id));

  const allUsers = new Set<string>();
  const startedUsers = new Set<string>();
  const completedUsers = new Set<string>();
  const impressionsByStep = new Map<string, Set<string>>();
  const completionsByStep = new Map<string, Set<string>>();
  for (const step of orderedSteps) {
    impressionsByStep.set(step.id, new Set());
    completionsByStep.set(step.id, new Set());
  }

  const daily = new Map<string, DailyAnalyticsPoint>();
  let totalImpressions = 0;
  let totalStepCompletions = 0;

  for (const event of scoped) {
    allUsers.add(event.endUserId);
    const day = utcDay(event.createdAt);
    let point = daily.get(day);
    if (!point) {
      point = { date: day, impressions: 0, stepCompletions: 0, completions: 0 };
      daily.set(day, point);
    }

    switch (event.eventType) {
      case "impression":
        totalImpressions += 1;
        startedUsers.add(event.endUserId);
        point.impressions += 1;
        if (event.stepId && stepIds.has(event.stepId)) {
          impressionsByStep.get(event.stepId)?.add(event.endUserId);
        }
        break;
      case "step_completed":
        totalStepCompletions += 1;
        point.stepCompletions += 1;
        if (event.stepId && stepIds.has(event.stepId)) {
          completionsByStep.get(event.stepId)?.add(event.endUserId);
        }
        break;
      case "completed":
        completedUsers.add(event.endUserId);
        point.completions += 1;
        break;
      case "dismissed":
        break;
    }
  }

  const startCount = startedUsers.size;
  let previousReach = startCount;
  const rows: StepFunnelRow[] = orderedSteps.map((step) => {
    const impressionUsers = impressionsByStep.get(step.id)?.size ?? 0;
    const stepCompletedUsers = completionsByStep.get(step.id)?.size ?? 0;
    const reachedUsers = Math.min(previousReach, impressionUsers);
    previousReach = reachedUsers;
    const dropOffs = Math.max(0, impressionUsers - stepCompletedUsers);
    return {
      stepId: step.id,
      orderIndex: step.orderIndex,
      title: step.title,
      cssSelector: step.cssSelector,
      impressions: impressionUsers,
      completions: stepCompletedUsers,
      dropOffs,
      dropOffRate: percent(dropOffs, impressionUsers),
      completionRate: percent(stepCompletedUsers, impressionUsers),
      reachedUsers,
      reachRate: percent(reachedUsers, startCount),
    };
  });

  const effectiveCompleted = startCount > 0 ? Math.min(completedUsers.size, startCount) : completedUsers.size;
  const funnel: FunnelPoint[] = [
    {
      label: "Started",
      kind: "start",
      stepId: null,
      users: startCount,
      rate: startCount > 0 ? 100 : 0,
    },
    ...rows.map((row, index): FunnelPoint => ({
      label: row.title || `Step ${index + 1}`,
      kind: "step",
      stepId: row.stepId,
      users: row.reachedUsers,
      rate: row.reachRate,
    })),
    {
      label: "Completed",
      kind: "complete",
      stepId: null,
      users: effectiveCompleted,
      rate: percent(effectiveCompleted, startCount),
    },
  ];

  return {
    flowId,
    totalEvents: scoped.length,
    uniqueUsers: allUsers.size,
    startedUsers: startCount,
    completedUsers: completedUsers.size,
    completionRate: percent(completedUsers.size, startCount),
    totalStepCompletions,
    totalImpressions,
    averageStepsPerStartedUser: startCount > 0 ? Math.round((totalStepCompletions / startCount) * 10) / 10 : 0,
    steps: rows,
    funnel,
    daily: [...daily.values()].filter((point) => point.date !== "unknown").sort((a, b) => a.date.localeCompare(b.date)),
  };
}

/** Share of users who reached the final step and finished it. */
export function finalStepConversion(analytics: FlowAnalytics): number {
  const last = analytics.steps.at(-1);
  if (!last || last.impressions === 0) return 0;
  return percent(last.completions, last.impressions);
}
