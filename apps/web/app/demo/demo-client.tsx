"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Download,
  Layers,
  Plug,
  Plus,
  RefreshCw,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type DemoScenario = "default" | "tooltip" | "banner";

interface DemoClientProps {
  preview: boolean;
  scenario: DemoScenario;
}

const DEMO_PUBLIC_KEY = "pk_demo_openguide";

const TRAFFIC = [
  { label: "W1", value: 24 },
  { label: "W2", value: 27 },
  { label: "W3", value: 26 },
  { label: "W4", value: 31 },
  { label: "W5", value: 29 },
  { label: "W6", value: 34 },
  { label: "W7", value: 33 },
  { label: "W8", value: 37 },
  { label: "W9", value: 39 },
  { label: "W10", value: 36 },
  { label: "W11", value: 41 },
  { label: "W12", value: 46 },
] as const;

const MAX_TRAFFIC = Math.max(...TRAFFIC.map((week) => week.value));

const TONES = {
  brand: "border-brand-500/25 bg-brand-500/10 text-brand-300",
  signal: "border-signal-500/25 bg-signal-500/10 text-signal-300",
  sky: "border-sky-400/25 bg-sky-400/10 text-sky-300",
  violet: "border-violet-400/25 bg-violet-400/10 text-violet-300",
} as const;

type Tone = keyof typeof TONES;

const STATS: Array<{
  label: string;
  value: string;
  delta: string;
  hint: string;
  icon: typeof Users;
  tone: Tone;
}> = [
  {
    label: "Active users",
    value: "48,210",
    delta: "+18.4%",
    hint: "vs. previous 30 days",
    icon: Users,
    tone: "brand",
  },
  {
    label: "Activation rate",
    value: "64.2%",
    delta: "+8.2 pts",
    hint: "completed first project",
    icon: Zap,
    tone: "signal",
  },
  {
    label: "Net revenue retention",
    value: "112%",
    delta: "+3.1 pts",
    hint: "expanding accounts",
    icon: TrendingUp,
    tone: "sky",
  },
  {
    label: "Reports exported",
    value: "1,284",
    delta: "+24.6%",
    hint: "shared with stakeholders",
    icon: Download,
    tone: "violet",
  },
];

const INTEGRATIONS = [
  { name: "Segment", detail: "Event pipeline", status: "Connected", accent: "bg-brand-400" },
  { name: "Stripe", detail: "Revenue & billing", status: "Connected", accent: "bg-sky-400" },
  { name: "Slack", detail: "Activation alerts", status: "Connected", accent: "bg-signal-400" },
  { name: "PostHog", detail: "Product analytics", status: "Available", accent: "bg-violet-400" },
] as const;

interface DemoProject {
  name: string;
  owner: string;
  status: "Live" | "Draft";
  change: string;
  updated: string;
}

const INITIAL_PROJECTS: DemoProject[] = [
  { name: "Northwind Web", owner: "Maya Chen", status: "Live", change: "+12.8%", updated: "2 min ago" },
  { name: "Mobile app", owner: "Devon Ruiz", status: "Live", change: "+6.4%", updated: "1 hr ago" },
  { name: "Checkout revamp", owner: "Priya Shah", status: "Draft", change: "+2.1%", updated: "Yesterday" },
];

const SCENARIO_COPY: Record<DemoScenario, { label: string; hint: string }> = {
  default: {
    label: "Tour + checklist",
    hint: "Default scenario: the Welcome tour appears first. Finish or skip it and the Launch checklist docks in the bottom-right corner.",
  },
  tooltip: {
    label: "Tooltip",
    hint: "Tooltip scenario: this URL matches *tooltip=1* with the trait plan=pro. The welcome tour also matches /demo* — finish or skip it (or reset guides) to see the Export help tooltip on the Export button.",
  },
  banner: {
    label: "Banner",
    hint: "Banner scenario: this URL matches *banner=1*. The welcome tour also matches /demo* — finish or skip it to reveal the Cohort retention announcement bar at the top of the page.",
  },
};

export function DemoClient({ preview, scenario }: DemoClientProps) {
  const injectedRef = useRef(false);
  const [projects, setProjects] = useState<DemoProject[]>(INITIAL_PROJECTS);
  const [inviteSent, setInviteSent] = useState(false);
  const [exported, setExported] = useState(false);

  // Embed the real widget after mount unless the builder is previewing this page.
  useEffect(() => {
    if (preview || injectedRef.current) return;
    injectedRef.current = true;
    const script = document.createElement("script");
    script.src = "/og.js";
    script.async = true;
    script.dataset.key = DEMO_PUBLIC_KEY;
    script.dataset.userId = `demo-${scenario}-visitor`;
    script.dataset.traits = JSON.stringify({
      plan: scenario === "default" ? "free" : "pro",
      role: "admin",
    });
    document.body.appendChild(script);
  }, [preview, scenario]);

  function addProject(): void {
    setProjects((current) => [
      {
        name: `New project ${current.length + 1}`,
        owner: "You",
        status: "Draft",
        change: "—",
        updated: "Just now",
      },
      ...current,
    ]);
  }

  function resetGuides(): void {
    try {
      const keys: string[] = [];
      for (let index = 0; index < window.localStorage.length; index += 1) {
        const key = window.localStorage.key(index);
        if (key && (key.startsWith("og_done_") || key.startsWith("og_check_"))) keys.push(key);
      }
      for (const key of keys) window.localStorage.removeItem(key);
    } catch {
      // localStorage may be unavailable (private mode); a reload still re-queries the widget.
    }
    window.location.reload();
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-ink-800/80 bg-ink-950/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <a href="/demo" className="flex items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-400 to-brand-600 text-ink-950 shadow-[0_8px_24px_-8px_rgba(16,185,129,0.85)]">
                <Activity className="size-4" strokeWidth={2.6} />
              </span>
              <span className="text-sm font-semibold tracking-tight text-mist-50">Northwind</span>
              <span className="hidden rounded-full border border-ink-700 bg-ink-900 px-2 py-0.5 text-[10px] font-medium text-mist-400 md:inline">
                Analytics
              </span>
            </a>
            <nav className="ml-2 hidden items-center gap-0.5 lg:flex" aria-label="Demo navigation">
              {["Overview", "Funnels", "Retention", "Reports"].map((item, index) => (
                <span
                  key={item}
                  className={cn(
                    "rounded-lg px-2.5 py-1.5 text-xs font-medium",
                    index === 0 ? "bg-ink-800 text-mist-100" : "text-mist-500",
                  )}
                >
                  {item}
                </span>
              ))}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span
              className="relative hidden size-8 items-center justify-center rounded-lg border border-ink-700 text-mist-400 sm:inline-flex"
              title="What's new"
            >
              <Sparkles className="size-3.5" />
              <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-signal-400" />
            </span>
            <button
              type="button"
              data-testid="invite-team"
              onClick={() => setInviteSent(true)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-ink-700 bg-ink-900/80 px-2.5 text-xs font-medium text-mist-200 transition-colors hover:border-ink-600 hover:bg-ink-800"
            >
              {inviteSent ? (
                <CheckCircle2 className="size-3.5 text-brand-300" />
              ) : (
                <UserPlus className="size-3.5 text-mist-400" />
              )}
              <span className="hidden sm:inline">{inviteSent ? "Invite sent" : "Invite team"}</span>
            </button>
            <button
              type="button"
              data-testid="create-project"
              onClick={addProject}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-brand-500 px-3 text-xs font-semibold text-ink-950 shadow-[0_10px_28px_-12px_rgba(16,185,129,0.95)] transition-colors hover:bg-brand-400"
            >
              <Plus className="size-3.5" strokeWidth={2.6} />
              New project
            </button>
            <span
              className="ml-0.5 flex size-8 items-center justify-center rounded-full bg-gradient-to-br from-signal-400 to-signal-600 text-[11px] font-bold text-ink-950"
              title="Maya Chen"
            >
              MC
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl space-y-4 px-4 py-6">
        <section
          data-testid="page-header"
          className="flex flex-wrap items-end justify-between gap-4"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-medium tracking-[0.16em] text-brand-300 uppercase">
              <span className="size-1.5 rounded-full bg-brand-400" />
              Workspace overview
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-mist-50 sm:text-[28px]">
              Good morning, Maya
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-mist-400">
              Activation climbed to <span className="font-medium text-mist-200">64.2%</span> this
              week and retention is holding above plan. Here is what changed across Northwind.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-ink-700 bg-ink-900/70 px-2.5 text-[11px] font-medium text-mist-300">
              <CalendarDays className="size-3.5 text-mist-500" />
              Last 30 days
            </span>
            <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-brand-500/25 bg-brand-500/[0.07] px-2.5 text-[11px] font-medium text-brand-200">
              <span className="size-1.5 animate-pulse rounded-full bg-brand-400" />
              Live data
            </span>
          </div>
        </section>

        <section data-testid="stats-grid" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {STATS.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-ink-800 bg-ink-900/70 p-4 transition-colors hover:border-ink-700"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-mist-400">{stat.label}</span>
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-lg border",
                    TONES[stat.tone],
                  )}
                >
                  <stat.icon className="size-3.5" />
                </span>
              </div>
              <div className="mt-2.5 text-2xl font-semibold tracking-[-0.03em] text-mist-50">
                {stat.value}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]">
                <span className="inline-flex items-center gap-0.5 font-medium text-brand-300">
                  <ArrowUpRight className="size-3" />
                  {stat.delta}
                </span>
                <span className="text-mist-500">{stat.hint}</span>
              </div>
            </div>
          ))}
        </section>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <section
            id="traffic-chart"
            className="rounded-2xl border border-ink-800 bg-ink-900/70 p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-mist-50">Weekly traffic</h2>
                <p className="mt-1 text-xs text-mist-500">
                  Sessions across web and mobile · last 12 weeks
                </p>
              </div>
              <button
                type="button"
                data-testid="export-report"
                onClick={() => setExported(true)}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-ink-700 bg-ink-900 px-2.5 text-xs font-medium text-mist-200 transition-colors hover:border-ink-600 hover:bg-ink-800"
              >
                {exported ? (
                  <CheckCircle2 className="size-3.5 text-brand-300" />
                ) : (
                  <Download className="size-3.5 text-mist-400" />
                )}
                {exported ? "Export queued" : "Export"}
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-2xl font-semibold tracking-[-0.03em] text-mist-50">42,860</div>
                <div className="mt-0.5 flex items-center gap-1 text-[11px] text-brand-300">
                  <ArrowUpRight className="size-3.5" />
                  +18.4% vs. previous period
                </div>
              </div>
              <div className="flex items-center gap-0.5 rounded-full border border-ink-700 bg-ink-950/60 p-0.5 text-[10px] font-medium">
                <span className="rounded-full bg-ink-800 px-2 py-1 text-mist-100">Sessions</span>
                <span className="px-2 py-1 text-mist-500">Users</span>
              </div>
            </div>

            <div className="mt-5 flex h-40 items-end gap-2" role="img" aria-label="Weekly sessions trending up over 12 weeks">
              {TRAFFIC.map((week) => {
                const height = Math.max(8, Math.round((week.value / MAX_TRAFFIC) * 100));
                const last = week.label === "W12";
                return (
                  <div
                    key={week.label}
                    className="group relative flex h-full flex-1 items-end"
                    title={`${week.label}: ${week.value}k sessions`}
                  >
                    <div
                      className={cn(
                        "w-full rounded-t-md transition-colors",
                        last ? "bg-brand-500" : "bg-ink-700 group-hover:bg-brand-500/70",
                      )}
                      style={{ height: `${height}%` }}
                    >
                      <div
                        className={cn(
                          "h-full w-full rounded-t-md bg-gradient-to-t to-transparent",
                          last ? "from-brand-600 to-brand-400/20" : "from-transparent to-brand-400/20",
                        )}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex gap-2">
              {TRAFFIC.map((week) => (
                <span
                  key={week.label}
                  className={cn(
                    "flex-1 text-center text-[10px]",
                    week.label === "W12" ? "font-semibold text-brand-300" : "text-mist-600",
                  )}
                >
                  {week.label}
                </span>
              ))}
            </div>
            {exported ? (
              <p className="mt-3 rounded-lg border border-brand-500/20 bg-brand-500/[0.05] px-3 py-2 text-[11px] text-brand-200">
                Report export queued — this demo does not download a real file.
              </p>
            ) : null}
          </section>

          <div className="space-y-4">
            <section
              id="integrations"
              className="rounded-2xl border border-ink-800 bg-ink-900/70 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-lg border border-ink-700 bg-ink-950/60 text-mist-300">
                    <Plug className="size-3.5" />
                  </span>
                  <h2 className="text-sm font-semibold text-mist-50">Integrations</h2>
                </div>
                <span className="rounded-full border border-brand-500/25 bg-brand-500/10 px-2 py-0.5 text-[10px] font-medium text-brand-300">
                  3 connected
                </span>
              </div>
              <ul className="mt-3 divide-y divide-ink-800/80">
                {INTEGRATIONS.map((item) => (
                  <li key={item.name} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className={cn("size-2 shrink-0 rounded-full", item.accent)} />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-mist-100">{item.name}</div>
                        <div className="truncate text-[11px] text-mist-500">{item.detail}</div>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                        item.status === "Connected"
                          ? "bg-ink-800 text-mist-300"
                          : "border border-dashed border-ink-600 text-mist-500",
                      )}
                    >
                      {item.status}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section
              id="pricing-upgrade"
              className="relative overflow-hidden rounded-2xl border border-signal-500/30 bg-gradient-to-br from-signal-500/[0.12] via-ink-900/80 to-ink-900/80 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-signal-500/35 bg-signal-500/10 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-signal-300 uppercase">
                  Pro plan
                </span>
                <TrendingUp className="size-4 text-signal-300" />
              </div>
              <h2 className="mt-2.5 text-sm font-semibold text-mist-50">Unlock advanced funnels</h2>
              <p className="mt-1 text-xs leading-relaxed text-mist-400">
                Cohort retention curves, unlimited tour steps, scheduled reports, and role-based
                access for growing teams.
              </p>
              <button
                type="button"
                className="mt-3 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-signal-500 px-3 text-xs font-semibold text-ink-950 transition-colors hover:bg-signal-400"
              >
                Upgrade workspace <ArrowUpRight className="size-3.5" />
              </button>
            </section>
          </div>
        </div>

        <section className="rounded-2xl border border-ink-800 bg-ink-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-800/80 px-4 py-3">
            <div className="flex items-center gap-2">
              <Layers className="size-4 text-mist-400" />
              <h2 className="text-sm font-semibold text-mist-50">Recent projects</h2>
            </div>
            <span className="text-[11px] text-mist-500">
              {projects.length} project{projects.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead>
                <tr className="border-b border-ink-800/70 text-[10px] tracking-wider text-mist-600 uppercase">
                  <th className="px-4 py-2.5 font-medium">Project</th>
                  <th className="px-4 py-2.5 font-medium">Owner</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Activation</th>
                  <th className="px-4 py-2.5 text-right font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/60">
                {projects.map((project, index) => (
                  <tr key={`${project.name}-${index}`} className="transition-colors hover:bg-ink-800/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="flex size-6 items-center justify-center rounded-md bg-brand-500/15 text-[10px] font-semibold text-brand-300">
                          {project.name.slice(0, 1)}
                        </span>
                        <span className="font-medium text-mist-100">{project.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-mist-400">{project.owner}</td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[10px] font-medium",
                          project.status === "Live"
                            ? "border-brand-500/25 bg-brand-500/10 text-brand-300"
                            : "border-ink-600 bg-ink-800/80 text-mist-400",
                        )}
                      >
                        {project.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "font-medium",
                          project.change.startsWith("+") ? "text-brand-300" : "text-mist-500",
                        )}
                      >
                        {project.change}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-mist-500">{project.updated}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <footer className="space-y-3 rounded-2xl border border-ink-800 bg-ink-900/50 p-4 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-72">
              <div className="flex items-center gap-2 font-medium text-mist-200">
                <BarChart3 className="size-3.5 text-brand-300" />
                OpenGuide live demo
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-mist-500">
                A fictional product page embedding <code className="font-mono text-mist-300">/og.js</code>{" "}
                with <code className="font-mono text-mist-300">{DEMO_PUBLIC_KEY}</code>.{" "}
                {preview
                  ? "Preview mode: the widget embed is disabled so the visual builder can inspect this page cleanly."
                  : SCENARIO_COPY[scenario].hint}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(["default", "tooltip", "banner"] as const).map((item) => {
                const href =
                  item === "default" ? "/demo" : `/demo?${item === "tooltip" ? "tooltip" : "banner"}=1`;
                return (
                  <a
                    key={item}
                    href={href}
                    className={cn(
                      "inline-flex h-7 items-center rounded-lg border px-2.5 text-[11px] font-medium transition-colors",
                      scenario === item && !preview
                        ? "border-brand-500/35 bg-brand-500/10 text-brand-200"
                        : "border-ink-700 bg-ink-900/70 text-mist-400 hover:border-ink-600 hover:text-mist-100",
                    )}
                  >
                    {SCENARIO_COPY[item].label}
                  </a>
                );
              })}
              <button
                type="button"
                onClick={resetGuides}
                className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-ink-700 bg-ink-900/70 px-2.5 text-[11px] font-medium text-mist-300 transition-colors hover:border-ink-600 hover:bg-ink-800 hover:text-mist-100"
              >
                <RefreshCw className="size-3" />
                Reset guides
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-800 pt-3 text-[11px] text-mist-600">
            <span>Northwind Analytics is fictional — no real customer data.</span>
            <a
              href="/overview"
              className="inline-flex items-center gap-1 font-medium text-brand-300 hover:underline"
            >
              Open the OpenGuide dashboard <ArrowUpRight className="size-3.5" />
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
