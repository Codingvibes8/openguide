import { count } from "drizzle-orm";
import { closeDatabase, getDatabase } from "./client";
import { hashEndUserId } from "./events";
import {
  flowEvents,
  flowSteps,
  flows,
  projects,
  workspaces,
  type NewFlow,
  type NewFlowEvent,
  type NewFlowStep,
  type NewProject,
  type NewWorkspace,
} from "./schema";
import { DEFAULT_THEME, type FlowType, type ProjectTheme, type StepPlacement, type TriggerNext } from "./types";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const IDS = {
  workspace: "00000000-0000-4000-8000-000000000001",
  project: "00000000-0000-4000-8100-000000000001",
  flow: (index: number) => `00000000-0000-4000-8200-${String(index).padStart(12, "0")}`,
  step: (flowIndex: number, stepIndex: number) => `00000000-0000-4000-8300-${String(flowIndex).padStart(2, "0")}${String(stepIndex).padStart(2, "0")}00000000`,
};

const DEMO_PUBLIC_KEY = "pk_demo_openguide";

const DEMO_THEME: ProjectTheme = {
  ...DEFAULT_THEME,
  primaryColor: "#10b981",
  accentColor: "#f59e0b",
  backgroundColor: "#0b1120",
  textColor: "#f8fafc",
  mutedTextColor: "#94a3b8",
  borderRadius: 14,
  fontFamily: "system",
};

interface SeedStep {
  selector: string;
  title: string;
  body: string;
  placement: StepPlacement;
  triggerNext: TriggerNext;
}

interface SeedFlow {
  index: number;
  name: string;
  type: FlowType;
  urlPattern: string;
  targetingRules: NewFlow["targetingRules"];
  status: NewFlow["status"];
  steps: SeedStep[];
}

const SEED_FLOWS: SeedFlow[] = [
  {
    index: 1,
    name: "Welcome tour",
    type: "tour",
    urlPattern: "/demo*",
    targetingRules: {},
    status: "published",
    steps: [
      {
        selector: '[data-testid="page-header"]',
        title: "Welcome to Northwind",
        body: "This is your **command center** for retention and product analytics.\n\nTake a 60-second tour of the workspace.",
        placement: "bottom",
        triggerNext: "next_btn",
      },
      {
        selector: '[data-testid="create-project"]',
        title: "Create a new project",
        body: "Projects group the events, dashboards, and teammates for one product.\n\nClick **New project** to see how quickly a workspace spins up.",
        placement: "bottom",
        triggerNext: "click",
      },
      {
        selector: '[data-testid="stats-grid"]',
        title: "Your metrics at a glance",
        body: "Active users, conversion, and revenue update in real time. Spot a trend, then drill into the cohort behind it.",
        placement: "bottom",
        triggerNext: "next_btn",
      },
      {
        selector: "#traffic-chart",
        title: "Traffic is trending up",
        body: "Weekly active users are up **18.4%** over the previous period. Hover any bar to inspect the exact count.",
        placement: "bottom",
        triggerNext: "next_btn",
      },
      {
        selector: '[data-testid="invite-team"]',
        title: "Bring your team along",
        body: "Invite product, growth, and engineering teammates so everyone shares the same activation funnel.",
        placement: "bottom",
        triggerNext: "next_btn",
      },
    ],
  },
  {
    index: 2,
    name: "Launch checklist",
    type: "checklist",
    urlPattern: "/demo*",
    targetingRules: {},
    status: "published",
    steps: [
      {
        selector: '[data-testid="create-project"]',
        title: "Create your first project",
        body: "Spin up a project for the product you want to measure.",
        placement: "bottom",
        triggerNext: "click",
      },
      {
        selector: '[data-testid="invite-team"]',
        title: "Invite a teammate",
        body: "Onboarding is a team sport — bring one collaborator in.",
        placement: "bottom",
        triggerNext: "click",
      },
      {
        selector: "#integrations",
        title: "Connect an integration",
        body: "Pipe events from Segment, Stripe, or your own SDK.",
        placement: "bottom",
        triggerNext: "click",
      },
      {
        selector: "#traffic-chart",
        title: "Review your first report",
        body: "Open the traffic report and bookmark it for your standup.",
        placement: "bottom",
        triggerNext: "click",
      },
    ],
  },
  {
    index: 3,
    name: "Export help tooltip",
    type: "tooltip",
    urlPattern: "*tooltip=1*",
    targetingRules: {
      all: [{ attribute: "plan", operator: "in", value: ["pro", "enterprise"] }],
    },
    status: "published",
    steps: [
      {
        selector: '[data-testid="export-report"]',
        title: "Export ready reports",
        body: "Download this dashboard as a CSV or share a live link with stakeholders.",
        placement: "bottom",
        triggerNext: "next_btn",
      },
    ],
  },
  {
    index: 4,
    name: "Cohort retention announcement",
    type: "banner",
    urlPattern: "*banner=1*",
    targetingRules: {},
    status: "published",
    steps: [
      {
        selector: "body",
        title: "New: Cohort retention is live",
        body: "See which users come back week after week. Open any project to explore retention curves.",
        placement: "top",
        triggerNext: "next_btn",
      },
    ],
  },
  {
    index: 5,
    name: "Pricing upgrade nudge",
    type: "tooltip",
    urlPattern: "/pricing*",
    targetingRules: {
      all: [{ attribute: "plan", operator: "equals", value: "free" }],
    },
    status: "draft",
    steps: [
      {
        selector: "#pricing-upgrade",
        title: "Unlock advanced funnels",
        body: "Upgrade to Pro for unlimited steps, team roles, and scheduled reports.",
        placement: "bottom",
        triggerNext: "next_btn",
      },
    ],
  },
];

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SimulationProfile {
  flowIndex: number;
  users: number;
  seed: number;
  complete: number[];
  reachNext: number[];
  finalComplete: number;
  dismissChance: number;
}

const SIMULATIONS: SimulationProfile[] = [
  {
    flowIndex: 1,
    users: 520,
    seed: 1101,
    complete: [0.96, 0.91, 0.87, 0.85, 0.83],
    reachNext: [0.94, 0.91, 0.89, 0.87],
    finalComplete: 0.97,
    dismissChance: 0.45,
  },
  {
    flowIndex: 2,
    users: 380,
    seed: 2202,
    complete: [0.89, 0.82, 0.79, 0.77],
    reachNext: [0.91, 0.86, 0.83],
    finalComplete: 0.93,
    dismissChance: 0.4,
  },
  {
    flowIndex: 3,
    users: 140,
    seed: 3303,
    complete: [0.88],
    reachNext: [],
    finalComplete: 0.96,
    dismissChance: 0.5,
  },
  {
    flowIndex: 4,
    users: 260,
    seed: 4404,
    complete: [0.74],
    reachNext: [],
    finalComplete: 0.9,
    dismissChance: 0.5,
  },
];

interface SeedStepRow {
  id: string;
  flowIndex: number;
  stepIndex: number;
}

function simulateEvents(now: Date, stepsByFlow: Map<number, SeedStepRow[]>): NewFlowEvent[] {
  const events: NewFlowEvent[] = [];

  for (const profile of SIMULATIONS) {
    const steps = stepsByFlow.get(profile.flowIndex) ?? [];
    if (steps.length === 0) continue;
    const flowId = IDS.flow(profile.flowIndex);
    const rng = mulberry32(profile.seed);
    const firstStep = steps[0];
    if (!firstStep) continue;

    for (let userIndex = 0; userIndex < profile.users; userIndex += 1) {
      const rawId = `seed-user-${profile.flowIndex}-${userIndex}`;
      const hashed = hashEndUserId(rawId);
      let timestamp = now.getTime() - (0.5 + rng() * 14) * DAY;
      const stepGap = () => 15_000 + Math.floor(rng() * 75_000);

      events.push({
        flowId,
        stepId: firstStep.id,
        endUserId: hashed,
        eventType: "impression",
        createdAt: new Date(timestamp),
      });

      for (let i = 0; i < steps.length; i += 1) {
        const step = steps[i];
        if (!step) break;
        const completeProb = profile.complete[i] ?? 0.8;
        timestamp += stepGap();

        if (rng() > completeProb) {
          if (rng() < profile.dismissChance) {
            events.push({
              flowId,
              stepId: step.id,
              endUserId: hashed,
              eventType: "dismissed",
              createdAt: new Date(timestamp),
            });
          }
          break;
        }

        events.push({
          flowId,
          stepId: step.id,
          endUserId: hashed,
          eventType: "step_completed",
          createdAt: new Date(timestamp),
        });

        const nextStep = steps[i + 1];
        if (!nextStep) {
          if (rng() < profile.finalComplete) {
            events.push({
              flowId,
              stepId: step.id,
              endUserId: hashed,
              eventType: "completed",
              createdAt: new Date(timestamp + 1_500),
            });
          } else if (rng() < profile.dismissChance) {
            events.push({
              flowId,
              stepId: step.id,
              endUserId: hashed,
              eventType: "dismissed",
              createdAt: new Date(timestamp + 1_500),
            });
          }
          break;
        }

        const advanceProb = profile.reachNext[i] ?? 0.85;
        if (rng() > advanceProb) {
          if (rng() < profile.dismissChance) {
            events.push({
              flowId,
              stepId: step.id,
              endUserId: hashed,
              eventType: "dismissed",
              createdAt: new Date(timestamp + 2_000),
            });
          }
          break;
        }

        timestamp += stepGap();
        events.push({
          flowId,
          stepId: nextStep.id,
          endUserId: hashed,
          eventType: "impression",
          createdAt: new Date(timestamp),
        });
      }
    }
  }

  return events.sort((a, b) => (a.createdAt instanceof Date && b.createdAt instanceof Date ? a.createdAt.getTime() - b.createdAt.getTime() : 0));
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

async function main(): Promise<void> {
  const ifEmpty = process.argv.includes("--if-empty");
  const db = getDatabase();
  const now = new Date();

  if (ifEmpty) {
    const [row] = await db.select({ value: count() }).from(workspaces);
    if (row && row.value > 0) {
      console.log(`[openguide] seed skipped — ${row.value} workspace(s) already exist (--if-empty)`);
      return;
    }
  }

  // Clearing workspaces cascades through projects → flows → steps → events.
  await db.delete(workspaces);

  const workspace: NewWorkspace = {
    id: IDS.workspace,
    name: "Northwind Labs",
    plan: "pro",
    apiKeysEncrypted: null,
    createdAt: new Date(now.getTime() - 45 * DAY),
    updatedAt: new Date(now.getTime() - 2 * DAY),
  };
  await db.insert(workspaces).values(workspace);

  const project: NewProject = {
    id: IDS.project,
    workspaceId: IDS.workspace,
    name: "Northwind Analytics",
    publicKey: DEMO_PUBLIC_KEY,
    allowedOrigins: ["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:3001"],
    themeJson: DEMO_THEME,
    createdAt: new Date(now.getTime() - 30 * DAY),
    updatedAt: new Date(now.getTime() - 3 * DAY),
  };
  await db.insert(projects).values(project);

  const flowRows: NewFlow[] = [];
  const stepRows: NewFlowStep[] = [];
  const stepsByFlow = new Map<number, SeedStepRow[]>();

  for (const flow of SEED_FLOWS) {
    const createdAt = new Date(now.getTime() - (20 - flow.index) * DAY);
    flowRows.push({
      id: IDS.flow(flow.index),
      projectId: IDS.project,
      name: flow.name,
      type: flow.type,
      urlPattern: flow.urlPattern,
      targetingRules: flow.targetingRules ?? {},
      status: flow.status,
      createdAt,
      updatedAt: createdAt,
    });

    const refs: SeedStepRow[] = [];
    flow.steps.forEach((step, stepIndex) => {
      const id = IDS.step(flow.index, stepIndex);
      stepRows.push({
        id,
        flowId: IDS.flow(flow.index),
        orderIndex: stepIndex,
        cssSelector: step.selector,
        title: step.title,
        bodyMarkdown: step.body,
        placement: step.placement,
        triggerNext: step.triggerNext,
        createdAt,
        updatedAt: createdAt,
      });
      refs.push({ id, flowIndex: flow.index, stepIndex });
    });
    stepsByFlow.set(flow.index, refs);
  }

  await db.insert(flows).values(flowRows);
  await db.insert(flowSteps).values(stepRows);

  const events = simulateEvents(now, stepsByFlow);
  for (const batch of chunk(events, 400)) {
    await db.insert(flowEvents).values(batch);
  }

  const byFlow = new Map<number, number>();
  for (const event of events) {
    const index = Number.parseInt(event.flowId.slice(-12), 10);
    byFlow.set(index, (byFlow.get(index) ?? 0) + 1);
  }

  console.log("[openguide] seed complete");
  console.log(`  workspace : ${workspace.name} (${workspace.plan})`);
  console.log(`  project   : ${project.name} · public key ${DEMO_PUBLIC_KEY}`);
  console.log(`  origins   : ${(project.allowedOrigins ?? []).join(", ")}`);
  console.log(`  flows     : ${flowRows.length} (${flowRows.filter((flow) => flow.status === "published").length} published)`);
  console.log(`  steps     : ${stepRows.length}`);
  console.log(`  events    : ${events.length}`);
  for (const flow of SEED_FLOWS) {
    console.log(`    - [${flow.status}] ${flow.name} (${flow.type}) → ${byFlow.get(flow.index) ?? 0} events`);
  }
}

main()
  .catch((error: unknown) => {
    console.error("[openguide] seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabase();
  });
