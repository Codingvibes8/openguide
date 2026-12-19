"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  CircleDot,
  Code2,
  ExternalLink,
  Globe,
  KeyRound,
  Layers,
  Rocket,
  Sparkles,
  Users,
  Workflow,
} from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { useProject } from "@/components/providers/project-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiFetch, errorMessage } from "@/lib/api-client";
import {
  FLOW_TYPE_LABELS,
  PLAN_LABELS,
  type AnalyticsResponse,
  type FlowSummary,
  type FlowsResponse,
} from "@/lib/client-types";
import { cn, formatNumber, formatPercent, formatRelativeDate } from "@/lib/utils";

interface FlowMetric {
  flow: FlowSummary;
  startedUsers: number;
  completionRate: number;
  finalStepConversion: number;
  totalEvents: number;
}

const TYPE_TONE: Record<FlowSummary["type"], "default" | "signal" | "sky" | "violet"> = {
  tour: "default",
  checklist: "signal",
  tooltip: "sky",
  banner: "violet",
};

function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "brand",
}: {
  label: string;
  value: string;
  hint: string;
  icon: typeof Users;
  tone?: "brand" | "signal" | "sky" | "violet";
}) {
  const toneClass = {
    brand: "border-brand-500/20 bg-brand-500/10 text-brand-300",
    signal: "border-signal-500/20 bg-signal-500/10 text-signal-300",
    sky: "border-sky-400/20 bg-sky-400/10 text-sky-300",
    violet: "border-violet-400/20 bg-violet-400/10 text-violet-300",
  }[tone];
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-medium tracking-wide text-mist-400">{label}</div>
          <div className="mt-2 text-[28px] leading-none font-semibold tracking-[-0.03em] text-mist-50">
            {value}
          </div>
          <div className="mt-2 text-[11px] leading-relaxed text-mist-500">{hint}</div>
        </div>
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl border", toneClass)}>
          <Icon className="size-4" />
        </span>
      </div>
    </Card>
  );
}

function EmbedSnippet({ appUrl, publicKey }: { appUrl: string; publicKey: string }) {
  const base = `${appUrl.replace(/\/+$/, "")}/og.js`;
  const snippet = useMemo(
    () =>
      [
        `<script src="${base}"`,
        `  data-key="${publicKey}"`,
        `  data-user-id="USER_ID"`,
        `  data-traits='{"plan":"pro"}'`,
        `  defer></script>`,
      ].join("\n"),
    [base, publicKey],
  );
  const minimalSnippet = `<script src="${base}" data-key="${publicKey}" defer></script>`;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg border border-ink-700 bg-ink-800 text-brand-300">
              <Code2 className="size-4" />
            </span>
            <div>
              <CardTitle>Embed snippet</CardTitle>
              <CardDescription>Paste before the closing body tag on your app.</CardDescription>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="traits">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <TabsList>
              <TabsTrigger value="traits">With traits</TabsTrigger>
              <TabsTrigger value="minimal">Minimal</TabsTrigger>
            </TabsList>
            <span className="font-mono text-[10px] text-mist-500">{publicKey}</span>
          </div>
          <TabsContent value="traits">
            <SnippetBlock code={snippet} />
          </TabsContent>
          <TabsContent value="minimal">
            <SnippetBlock code={minimalSnippet} />
          </TabsContent>
        </Tabs>
        <div className="mt-4 grid gap-2 text-[11px] leading-relaxed text-mist-500 sm:grid-cols-3">
          <div className="flex gap-2">
            <KeyRound className="mt-0.5 size-3.5 shrink-0 text-brand-400" />
            <span>
              <code className="font-mono text-mist-300">data-key</code> is public. Never put secrets in
              the snippet.
            </span>
          </div>
          <div className="flex gap-2">
            <Users className="mt-0.5 size-3.5 shrink-0 text-signal-400" />
            <span>
              <code className="font-mono text-mist-300">data-user-id</code> is HMAC-hashed before
              storage.
            </span>
          </div>
          <div className="flex gap-2">
            <Globe className="mt-0.5 size-3.5 shrink-0 text-sky-400" />
            <span>
              <code className="font-mono text-mist-300">data-traits</code> drives flow targeting rules.
            </span>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-700/70 bg-ink-950/50 px-3 py-2">
          <span className="text-[11px] text-mist-500">
            Also available: <code className="font-mono text-mist-300">data-api</code> for custom domains
            and <code className="font-mono text-mist-300">data-user-id</code> for logged-in users.
          </span>
          <CopyButton value={snippet} label="Copy snippet" />
        </div>
      </CardContent>
    </Card>
  );
}

function SnippetBlock({ code }: { code: string }) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-ink-700 bg-ink-950">
      <div className="flex items-center gap-1.5 border-b border-ink-800 px-3 py-2">
        <span className="size-2 rounded-full bg-red-400/70" />
        <span className="size-2 rounded-full bg-signal-400/70" />
        <span className="size-2 rounded-full bg-brand-400/70" />
        <span className="ml-2 font-mono text-[10px] text-mist-600">index.html</span>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[11.5px] leading-relaxed text-mist-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-64" />
        </div>
        <Skeleton className="h-9 w-28" />
      </div>
      <Skeleton className="h-32 w-full rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-32 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </div>
  );
}

export function OverviewClient({ appUrl }: { appUrl: string }) {
  const {
    activeProject,
    activeWorkspace,
    projects,
    loading: projectsLoading,
    error: projectsError,
    activeProjectId,
  } = useProject();
  const [metrics, setMetrics] = useState<FlowMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (projectsLoading) return;
    if (!activeProjectId) {
      setMetrics([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    void (async () => {
      try {
        const { flows } = await apiFetch<FlowsResponse>(`/api/flows?projectId=${activeProjectId}`);
        const settled = await Promise.allSettled(
          flows.map((flow) =>
            apiFetch<AnalyticsResponse>(`/api/flows/${flow.id}/analytics?days=30`),
          ),
        );
        if (cancelled) return;
        const next: FlowMetric[] = flows.map((flow, index) => {
          const result = settled[index];
          const payload = result?.status === "fulfilled" ? result.value : null;
          return {
            flow,
            startedUsers: payload?.analytics.startedUsers ?? 0,
            completionRate: payload?.analytics.completionRate ?? 0,
            finalStepConversion: payload?.finalStepConversion ?? 0,
            totalEvents: payload?.analytics.totalEvents ?? 0,
          };
        });
        setMetrics(next);
      } catch (caught) {
        if (!cancelled) setError(errorMessage(caught));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeProjectId, projectsLoading]);

  const totals = useMemo(() => {
    const startedUsers = metrics.reduce((sum, item) => sum + item.startedUsers, 0);
    const totalEvents = metrics.reduce((sum, item) => sum + item.totalEvents, 0);
    const weightedCompletion =
      startedUsers > 0
        ? metrics.reduce((sum, item) => sum + (item.completionRate * item.startedUsers) / 100, 0) /
          startedUsers *
          100
        : 0;
    const published = metrics.filter((item) => item.flow.status === "published").length;
    return { startedUsers, totalEvents, weightedCompletion, published };
  }, [metrics]);

  const topFlows = useMemo(
    () => [...metrics].sort((a, b) => b.startedUsers - a.startedUsers).slice(0, 6),
    [metrics],
  );

  if (projectsLoading) return <LoadingSkeleton />;

  if (projectsError) {
    return (
      <Card className="border-red-500/25 bg-red-500/[0.04] p-6">
        <p className="text-sm font-medium text-red-300">Could not load your workspaces</p>
        <p className="mt-1 text-sm text-mist-400">{projectsError}</p>
      </Card>
    );
  }

  if (!activeProject) {
    return (
      <div className="mx-auto max-w-xl py-16">
        <Card className="p-8 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-brand-500/25 bg-brand-500/10 text-brand-300">
            <Rocket className="size-5" />
          </div>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-mist-50">Create your first project</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-mist-400">
            A project maps to one app or website you want to guide. Add one in Settings to get your
            embed key and start building flows.
          </p>
          <Button asChild className="mt-5">
            <Link href="/settings">
              Go to Settings <ArrowRight />
            </Link>
          </Button>
        </Card>
      </div>
    );
  }

  const theme = activeProject.themeJson;
  const initials = activeProject.name.slice(0, 1).toUpperCase() || "P";

  return (
    <div className="space-y-6">
      <div className="og-rise flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-medium tracking-[0.16em] text-brand-400 uppercase">
            <CircleDot className="size-3" /> Overview
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-mist-50 sm:text-[28px]">
            Good to see you — here&apos;s how onboarding is performing.
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-mist-400">
            {activeWorkspace?.name ?? "Your workspace"} · {PLAN_LABELS[activeWorkspace?.plan ?? "free"]} plan ·{" "}
            {projects.length} project{projects.length === 1 ? "" : "s"} configured.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <a href="/demo" target="_blank" rel="noreferrer">
              <ExternalLink /> Open live demo
            </a>
          </Button>
          <Button asChild>
            <Link href="/flows?create=1">
              <Workflow /> New flow
            </Link>
          </Button>
        </div>
      </div>

      <Card className="og-rise relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-1/2 opacity-70"
          style={{
            background: `radial-gradient(420px 180px at 80% 20%, ${theme.primaryColor}22, transparent 70%), radial-gradient(300px 160px at 95% 90%, ${theme.accentColor}18, transparent 70%)`,
          }}
        />
        <div className="relative flex flex-wrap items-center justify-between gap-5 p-5 sm:p-6">
          <div className="flex min-w-0 items-center gap-4">
            <div
              className="flex size-12 shrink-0 items-center justify-center rounded-2xl text-lg font-semibold text-ink-950 shadow-lg"
              style={{ backgroundColor: theme.primaryColor }}
            >
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-semibold tracking-tight text-mist-50">
                  {activeProject.name}
                </h2>
                <Badge variant="default">Active project</Badge>
                <Badge variant="neutral">{PLAN_LABELS[activeWorkspace?.plan ?? "free"]}</Badge>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mist-500">
                <span className="font-mono text-mist-300">{activeProject.publicKey}</span>
                <span className="inline-flex items-center gap-1">
                  <Globe className="size-3" /> {activeProject.allowedOrigins.length} allowed origin
                  {activeProject.allowedOrigins.length === 1 ? "" : "s"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Activity className="size-3" /> Updated {formatRelativeDate(activeProject.updatedAt)}
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link href="/flows">View flows</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/settings">
                Project settings <ArrowUpRight />
              </Link>
            </Button>
          </div>
        </div>
      </Card>

      {error ? (
        <p className="rounded-xl border border-red-500/25 bg-red-500/[0.05] px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Started onboarding"
          value={formatNumber(totals.startedUsers)}
          hint="Unique visitors who saw a first step (30 days)"
          icon={Users}
        />
        <KpiCard
          label="Completion rate"
          value={formatPercent(totals.weightedCompletion)}
          hint="Visitors who finished the whole flow"
          icon={CheckCircle2}
          tone="signal"
        />
        <KpiCard
          label="Flows live"
          value={`${totals.published}/${metrics.length || 0}`}
          hint="Published flows in this project"
          icon={Layers}
          tone="sky"
        />
        <KpiCard
          label="Tracked events"
          value={formatNumber(totals.totalEvents)}
          hint="Impressions, step completions & dismissals"
          icon={BarChart3}
          tone="violet"
        />
      </div>

      {loading ? (
        <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-6">
            <EmbedSnippet appUrl={appUrl} publicKey={activeProject.publicKey} />

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="size-4 text-signal-400" /> Launch checklist
                </CardTitle>
                <CardDescription>Three steps to a production-ready onboarding tour.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2.5">
                {[
                  {
                    done: true,
                    title: "Copy your embed snippet",
                    body: "Your public key is ready and allowed origins are configured.",
                  },
                  {
                    done: metrics.length > 0,
                    title: "Shape a flow in the visual builder",
                    body: "Point-and-click resilient selectors, reorder steps, or draft with AI.",
                  },
                  {
                    done: false,
                    title: "Connect a BYOK AI key (optional)",
                    body: "Store an OpenAI, Anthropic, or Gemini key encrypted at rest in Settings.",
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="flex gap-3 rounded-xl border border-ink-700/60 bg-ink-950/40 p-3.5"
                  >
                    {item.done ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-400" />
                    ) : (
                      <CircleDot className="mt-0.5 size-4 shrink-0 text-mist-600" />
                    )}
                    <div>
                      <div className="text-sm font-medium text-mist-100">{item.title}</div>
                      <div className="mt-0.5 text-xs leading-relaxed text-mist-500">{item.body}</div>
                    </div>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button asChild variant="secondary" size="sm">
                    <Link href="/builder">Open visual builder</Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/settings">Configure AI keys</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader className="flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle>Flow performance</CardTitle>
                  <CardDescription>Last 30 days, ranked by visitors reached.</CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/analytics">
                    Analytics <ArrowRight />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-2">
                {topFlows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-ink-700 px-4 py-8 text-center text-sm text-mist-500">
                    No flows yet. Create one to start collecting impressions.
                  </div>
                ) : (
                  topFlows.map(({ flow, startedUsers, completionRate, totalEvents }) => (
                    <Link
                      key={flow.id}
                      href={`/builder/${flow.id}`}
                      className="group flex items-center gap-3 rounded-xl border border-transparent p-2.5 transition-colors hover:border-ink-700 hover:bg-ink-800/50"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-ink-700 bg-ink-900 text-mist-400 group-hover:text-brand-300">
                        {flow.type === "tour" ? (
                          <Rocket className="size-4" />
                        ) : flow.type === "checklist" ? (
                          <CheckCircle2 className="size-4" />
                        ) : flow.type === "tooltip" ? (
                          <Sparkles className="size-4" />
                        ) : (
                          <Activity className="size-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-mist-100">{flow.name}</span>
                          <Badge variant={TYPE_TONE[flow.type]}>{FLOW_TYPE_LABELS[flow.type]}</Badge>
                          {flow.status === "draft" ? <Badge variant="muted">Draft</Badge> : null}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-mist-500">
                          <span>{flow.steps.length} steps</span>
                          <span>{formatNumber(startedUsers)} started</span>
                          <span>{formatNumber(totalEvents)} events</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-semibold text-mist-100">
                          {formatPercent(completionRate)}
                        </div>
                        <div className="text-[10px] text-mist-500">completed</div>
                      </div>
                    </Link>
                  ))
                )}
                {topFlows.length > 0 ? (
                  <div className="pt-2">
                    <Button asChild variant="outline" size="sm" className="w-full">
                      <Link href="/analytics">
                        <BarChart3 /> Explore full funnel analytics
                      </Link>
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <div className="border-b border-ink-700/60 bg-ink-950/40 px-5 py-4">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Globe className="size-4 text-brand-300" /> Live preview target
                </CardTitle>
                <CardDescription className="mt-1">
                  The seeded flows target <code className="font-mono text-mist-300">/demo*</code>. Open it
                  to see the widget in action.
                </CardDescription>
              </div>
              <CardContent className="pt-4">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-ink-700 bg-ink-950/60 p-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-mist-100">
                      <span className="size-1.5 rounded-full bg-brand-400" /> Northwind Analytics demo
                    </div>
                    <div className="mt-1 truncate font-mono text-[11px] text-mist-500">{appUrl}/demo</div>
                  </div>
                  <Button asChild size="sm" variant="secondary">
                    <a href="/demo" target="_blank" rel="noreferrer">
                      Open <ExternalLink />
                    </a>
                  </Button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                  <a
                    href="/demo?tooltip=1"
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-ink-700/70 px-3 py-2 text-mist-300 transition-colors hover:border-brand-500/30 hover:text-mist-100"
                  >
                    Tooltip target
                  </a>
                  <a
                    href="/demo?banner=1"
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-ink-700/70 px-3 py-2 text-mist-300 transition-colors hover:border-brand-500/30 hover:text-mist-100"
                  >
                    Banner target
                  </a>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
