import { describe, expect, it } from "vitest";
import { aggregateFlowAnalytics, finalStepConversion } from "../src/analytics";
import type { AnalyticsEventInput, AnalyticsStepInput, EventType } from "../src/types";

const FLOW = "flow-1";
const steps: AnalyticsStepInput[] = [
  { id: "s1", orderIndex: 0, title: "Welcome", cssSelector: "#welcome" },
  { id: "s2", orderIndex: 1, title: "Create project", cssSelector: "#create" },
  { id: "s3", orderIndex: 2, title: "Invite team", cssSelector: "#invite" },
];

function ev(user: string, stepId: string | null, eventType: EventType, day = "2026-12-01", flowId = FLOW): AnalyticsEventInput {
  return { flowId, stepId, eventType, endUserId: user, createdAt: `${day}T12:00:00.000Z` };
}

const events: AnalyticsEventInput[] = [
  // u1 completes everything
  ev("u1", "s1", "impression", "2026-12-01"),
  ev("u1", "s1", "step_completed", "2026-12-01"),
  ev("u1", "s2", "impression", "2026-12-01"),
  ev("u1", "s2", "step_completed", "2026-12-01"),
  ev("u1", "s3", "impression", "2026-12-01"),
  ev("u1", "s3", "step_completed", "2026-12-01"),
  ev("u1", "s3", "completed", "2026-12-02"),
  // u2 drops at step 2
  ev("u2", "s1", "impression", "2026-12-01"),
  ev("u2", "s1", "step_completed", "2026-12-01"),
  ev("u2", "s2", "impression", "2026-12-01"),
  ev("u2", "s2", "dismissed", "2026-12-01"),
  // u3 dismisses on step 1
  ev("u3", "s1", "impression", "2026-12-02"),
  ev("u3", "s1", "dismissed", "2026-12-02"),
  // u4 reaches step 3 but does not finish it or the tour
  ev("u4", "s1", "impression", "2026-12-02"),
  ev("u4", "s1", "step_completed", "2026-12-02"),
  ev("u4", "s2", "impression", "2026-12-02"),
  ev("u4", "s2", "step_completed", "2026-12-02"),
  ev("u4", "s3", "impression", "2026-12-02"),
  // noise from another flow must be ignored
  ev("u9", "x1", "impression", "2026-12-02", "other-flow"),
  ev("u9", "x1", "completed", "2026-12-02", "other-flow"),
];

describe("aggregateFlowAnalytics", () => {
  it("computes unique-user step metrics for the requested flow only", () => {
    const result = aggregateFlowAnalytics(FLOW, steps, events);
    expect(result.flowId).toBe(FLOW);
    expect(result.totalEvents).toBe(18);
    expect(result.uniqueUsers).toBe(4);
    expect(result.startedUsers).toBe(4);
    expect(result.completedUsers).toBe(1);
    expect(result.completionRate).toBe(25);
    expect(result.totalImpressions).toBe(9);
    expect(result.totalStepCompletions).toBe(6);
    expect(result.averageStepsPerStartedUser).toBe(1.5);

    expect(result.steps).toHaveLength(3);
    const [s1, s2, s3] = result.steps;
    expect(s1).toMatchObject({ stepId: "s1", impressions: 4, completions: 3, dropOffs: 1, dropOffRate: 25, completionRate: 75, reachedUsers: 4, reachRate: 100 });
    expect(s2).toMatchObject({ stepId: "s2", impressions: 3, completions: 2, dropOffs: 1, dropOffRate: 33.3, completionRate: 66.7, reachedUsers: 3, reachRate: 75 });
    expect(s3).toMatchObject({ stepId: "s3", impressions: 2, completions: 1, dropOffs: 1, dropOffRate: 50, completionRate: 50, reachedUsers: 2, reachRate: 50 });
  });

  it("builds a monotonically non-increasing funnel", () => {
    const result = aggregateFlowAnalytics(FLOW, steps, events);
    expect(result.funnel.map((point) => [point.label, point.users, point.rate])).toEqual([
      ["Started", 4, 100],
      ["Welcome", 4, 100],
      ["Create project", 3, 75],
      ["Invite team", 2, 50],
      ["Completed", 1, 25],
    ]);
    for (let i = 1; i < result.funnel.length; i += 1) {
      expect(result.funnel[i]?.users ?? 0).toBeLessThanOrEqual(result.funnel[i - 1]?.users ?? 0);
    }
  });

  it("groups daily activity and sorts by date", () => {
    const result = aggregateFlowAnalytics(FLOW, steps, events);
    expect(result.daily).toEqual([
      { date: "2026-12-01", impressions: 5, stepCompletions: 4, completions: 0 },
      { date: "2026-12-02", impressions: 4, stepCompletions: 2, completions: 1 },
    ]);
  });

  it("deduplicates repeated events from the same hashed user", () => {
    const doubled = [...events, ...events.filter((event) => event.flowId === FLOW)];
    const result = aggregateFlowAnalytics(FLOW, steps, doubled);
    expect(result.startedUsers).toBe(4);
    expect(result.completedUsers).toBe(1);
    expect(result.steps[0]?.impressions).toBe(4);
    expect(result.steps[0]?.completions).toBe(3);
    expect(result.steps[0]?.dropOffs).toBe(1);
  });

  it("never lets reach exceed the previous step when events arrive out of order", () => {
    const skewed: AnalyticsEventInput[] = [
      ev("a", "s1", "impression"),
      ev("b", "s1", "impression"),
      // two users somehow fired an impression for s2 without s1 impressions
      ev("c", "s2", "impression"),
      ev("d", "s2", "impression"),
    ];
    const result = aggregateFlowAnalytics(FLOW, steps, skewed);
    // Four people started (fired an impression); only two ever reached step 1.
    expect(result.startedUsers).toBe(4);
    expect(result.steps[0]?.reachedUsers).toBe(2);
    expect(result.steps[1]?.reachedUsers).toBe(2);
    expect(result.steps[1]?.reachRate).toBe(50);
    expect(result.funnel.every((point, index, all) => index === 0 || point.users <= (all[index - 1]?.users ?? 0))).toBe(true);
  });

  it("returns safe zeros when there are no events", () => {
    const empty = aggregateFlowAnalytics(FLOW, steps, []);
    expect(empty.startedUsers).toBe(0);
    expect(empty.completionRate).toBe(0);
    expect(empty.steps[0]).toMatchObject({ impressions: 0, completions: 0, dropOffRate: 0, completionRate: 0, reachRate: 0 });
    expect(empty.funnel[0]).toMatchObject({ users: 0, rate: 0 });
    expect(finalStepConversion(empty)).toBe(0);
  });

  it("computes final-step conversion", () => {
    expect(finalStepConversion(aggregateFlowAnalytics(FLOW, steps, events))).toBe(50);
  });

  it("does not let completion exceed 100% when completed events arrive without impressions", () => {
    const weird: AnalyticsEventInput[] = [ev("u1", "s1", "impression"), ev("u1", "s1", "completed"), ev("u2", "s1", "completed")];
    const result = aggregateFlowAnalytics(FLOW, steps, weird);
    expect(result.completionRate).toBe(100);
    expect(result.funnel.at(-1)?.users).toBe(1);
  });
});
