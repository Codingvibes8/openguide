"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Layers,
  Loader2,
  RefreshCw,
  TrendingDown,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useProject } from "@/components/providers/project-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/misc";
import { apiFetch, errorMessage } from "@/lib/api-client";
import {
  FLOW_TYPE_LABELS,
  type AnalyticsResponse,
  type FlowsResponse,
  type FlowSummary,
} from "@/lib/client-types";
import { cn, formatNumber, formatPercent } from "@/lib/utils";

const DAY_OPTIONS = [7, 30, 90] as const;

function Kpi({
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
  tone?: "brand" | "signal" | "sky" | "rose";
}) {
  const toneClass = {
    brand: "border-brand-500/20 bg-brand-500/10 text-brand-300",
    signal: "border-signal-500/20 bg-signal-500/10 text-signal-300",
    sky: "border-sky-400/20 bg-sky-400/10 text-sky-300",
    rose: "border-rose-400/20 bg-rose-400/10 text-rose-300",
  }[tone];
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-medium text-mist-400">{label}</div>
          <div className="mt-2 text-[26px] leading-none font-semibold tracking-[-0.03em] text-mist-50">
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

function shortLabel(label: string, max = 26): string {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}

function formatDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(date);
}

export function AnalyticsClient() {
  const { activeProject, activeProjectId, loading: projectsLoading } = useProject();
  const [flows, setFlows] = useState<FlowSummary[]>([]);
  const [flowsLoading, setFlowsLoading] = useState(true);
  const [selectedFlowId, setSelectedFlowId] = useState<string>("");
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (projectsLoading) return;
    if (!activeProjectId) {
      setFlows([]);
      setFlowsLoading(false);
      return;
    }
    let cancelled = false;
    setFlowsLoading(true);
    void (async () => {
      try {
        const payload = await apiFetch<FlowsResponse>(`/api/flows?projectId=${activeProjectId}`);
        if (cancelled) return;
        setFlows(payload.flows);
        const requested = new URLSearchParams(window.location.search).get("flowId");
        setSelectedFlowId((current) => {
          if (current && payload.flows.some((flow) => flow.id === current)) return current;
          if (requested && payload.flows.some((flow) => flow.id === requested)) return requested;
          const withSteps =
            payload.flows.find((flow) => flow.status === "published" && flow.steps.length > 0) ??
            payload.flows.find((flow) => flow.steps.length > 0) ??
            payload.flows[0];
          return withSteps?.id ?? "";
        });
      } catch (caught) {
        if (!cancelled) setError(errorMessage(caught));
      } finally {
        if (!cancelled) setFlowsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeProjectId, projectsLoading]);

  useEffect(() => {
    if (!selectedFlowId) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const payload = await apiFetch<AnalyticsResponse>(
          `/api/flows/${selectedFlowId}/analytics?days=${days}`,
        );
        if (!cancelled) setData(payload);
      } catch (caught) {
        if (!cancelled) {
          setData(null);
          setError(errorMessage(caught));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedFlowId, days, refreshTick]);

  const analytics = data?.analytics ?? null;
  const selectedFlow = flows.find((flow) => flow.id === selectedFlowId) ?? null;

  const funnelData = useMemo(
    () =>
      (analytics?.funnel ?? []).map((point) => ({
        label: point.kind === "start" ? "Started" : point.kind === "complete" ? "Completed" : shortLabel(point.label),
        fullLabel: point.label,
        users: point.users,
        rate: point.rate,
        kind: point.kind,
      })),
    [analytics],
  );

  const dailyData = useMemo(
    () =>
      (analytics?.daily ?? []).map((point) => ({
        day: formatDay(point.date),
        impressions: point.impressions,
        stepCompletions: point.stepCompletions,
        completions: point.completions,
      })),
    [analytics],
  );

  const worstDropOff = useMemo(() => {
    const rows = analytics?.steps ?? [];
    if (rows.length === 0) return null;
    return [...rows].sort((a, b) => b.dropOffs - a.dropOffs)[0] ?? null;
  }, [analytics]);

  if (projectsLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-80" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-32 rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-6 xl:grid-cols-2">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="og-rise flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-medium tracking-[0.16em] text-brand-400 uppercase">
            <BarChart3 className="size-3" /> Analytics
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-mist-50">
            Funnel, drop-off &amp; completion
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-mist-400">
            Aggregated from hashed impressions, step completions, and dismissals
            {activeProject ? ` for ${activeProject.name}` : ""}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedFlowId} onValueChange={setSelectedFlowId} disabled={flows.length === 0}>
            <SelectTrigger className="w-[220px]" aria-label="Select flow">
              <SelectValue placeholder="Select a flow" />
            </SelectTrigger>
            <SelectContent>
              {flows.map((flow) => (
                <SelectItem key={flow.id} value={flow.id}>
                  {flow.name} · {FLOW_TYPE_LABELS[flow.type]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={String(days)} onValueChange={(value) => setDays(Number(value))}>
            <SelectTrigger className="w-[128px]" aria-label="Date range">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DAY_OPTIONS.map((option) => (
                <SelectItem key={option} value={String(option)}>
                  Last {option} days
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            aria-label="Refresh analytics"
            onClick={() => {
              setRefreshTick((tick) => tick + 1);
              toast.info("Refreshing analytics…");
            }}
          >
            <RefreshCw className={loading ? "animate-spin" : undefined} />
          </Button>
        </div>
      </div>

      {error ? (
        <p className="rounded-xl border border-red-500/25 bg-red-500/[0.05] px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      {flowsLoading ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <Skeleton key={item} className="h-32 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      ) : flows.length === 0 ? (
        <Card className="p-10 text-center">
          <div className="mx-auto flex size-11 items-center justify-center rounded-xl border border-brand-500/25 bg-brand-500/10 text-brand-300">
            <BarChart3 className="size-5" />
          </div>
          <h2 className="mt-3 text-base font-semibold text-mist-50">No flows to analyze yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-mist-400">
            Create a flow, publish it, and open the live demo to start collecting impressions.
          </p>
          <Button asChild className="mt-4">
            <Link href="/flows">Go to flows</Link>
          </Button>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs text-mist-500">
            <Badge variant={selectedFlow?.status === "published" ? "default" : "muted"}>
              {selectedFlow?.status === "published" ? "Published" : "Draft"}
            </Badge>
            {selectedFlow ? <span>{selectedFlow.name}</span> : null}
            {selectedFlow ? <span className="font-mono text-mist-600">{selectedFlow.urlPattern}</span> : null}
            {selectedFlow ? (
              <Link
                href={`/builder/${selectedFlow.id}`}
                className="text-brand-300 underline-offset-4 hover:underline"
              >
                Edit in builder →
              </Link>
            ) : null}
          </div>

          {analytics ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Kpi
                  label="Started users"
                  value={formatNumber(analytics.startedUsers)}
                  hint={`${formatNumber(analytics.uniqueUsers)} unique users produced ${formatNumber(analytics.totalEvents)} events`}
                  icon={Users}
                />
                <Kpi
                  label="Completion rate"
                  value={formatPercent(analytics.completionRate)}
                  hint={`${formatNumber(analytics.completedUsers)} users finished the whole flow`}
                  icon={CheckCircle2}
                  tone="signal"
                />
                <Kpi
                  label="Final step conversion"
                  value={formatPercent(data?.finalStepConversion ?? 0)}
                  hint="Share of users reaching the last step who complete it"
                  icon={Layers}
                  tone="sky"
                />
                <Kpi
                  label="Avg steps per user"
                  value={analytics.averageStepsPerStartedUser.toFixed(1)}
                  hint={`${formatNumber(analytics.totalStepCompletions)} step completions in range`}
                  icon={Clock}
                  tone="brand"
                />
              </div>

              <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
                <Card>
                  <CardHeader className="flex-row items-start justify-between gap-3">
                    <div>
                      <CardTitle>Step funnel</CardTitle>
                      <CardDescription>
                        Users who reached each step, capped by the previous step.
                      </CardDescription>
                    </div>
                    {loadedBadge(analytics.startedUsers === 0)}
                  </CardHeader>
                  <CardContent>
                    {funnelData.length === 0 ? (
                      <div className="flex h-64 items-center justify-center text-sm text-mist-500">
                        No steps in this flow yet.
                      </div>
                    ) : (
                      <div
                        style={{ height: Math.max(220, funnelData.length * 46 + 30) }}
                        className="w-full"
                      >
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={funnelData}
                            layout="vertical"
                            margin={{ top: 4, right: 54, bottom: 4, left: 4 }}
                          >
                            <CartesianGrid horizontal={false} stroke="#1b2839" />
                            <XAxis type="number" hide />
                            <YAxis
                              type="category"
                              dataKey="label"
                              width={150}
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: "#a0b2c9", fontSize: 11 }}
                            />
                            <RechartsTooltip
                              cursor={{ fill: "rgba(38,54,76,0.35)" }}
                              content={({ active, payload }) => {
                                if (!active || !payload || payload.length === 0) return null;
                                const row = payload[0]?.payload as
                                  | { fullLabel?: string; users?: number; rate?: number }
                                  | undefined;
                                if (!row) return null;
                                return (
                                  <div className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs shadow-xl">
                                    <div className="font-medium text-mist-100">
                                      {row.fullLabel ?? "Step"}
                                    </div>
                                    <div className="mt-1 text-mist-300">
                                      {formatNumber(row.users ?? 0)} users · {formatPercent(row.rate ?? 0)} of started
                                    </div>
                                  </div>
                                );
                              }}
                            />
                            <Bar dataKey="users" fill="#10b981" radius={[0, 6, 6, 0]} barSize={20}>
                              <LabelList
                                dataKey="users"
                                position="right"
                                fill="#e2eaf4"
                                fontSize={11}
                                formatter={(value) => formatNumber(Number(value))}
                              />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Daily activity</CardTitle>
                    <CardDescription>Impressions, step completions, and finished flows per day.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {dailyData.length === 0 ? (
                      <div className="flex h-64 items-center justify-center text-sm text-mist-500">
                        No events in the selected window.
                      </div>
                    ) : (
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={dailyData} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                            <defs>
                              <linearGradient id="ogImpressions" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#10b981" stopOpacity={0.35} />
                                <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
                              </linearGradient>
                              <linearGradient id="ogStepCompletions" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.25} />
                                <stop offset="100%" stopColor="#f59e0b" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid vertical={false} stroke="#1b2839" strokeDasharray="3 3" />
                            <XAxis
                              dataKey="day"
                              tick={{ fill: "#8296af", fontSize: 10 }}
                              axisLine={false}
                              tickLine={false}
                              minTickGap={24}
                            />
                            <YAxis
                              tick={{ fill: "#8296af", fontSize: 10 }}
                              axisLine={false}
                              tickLine={false}
                              allowDecimals={false}
                            />
                            <RechartsTooltip
                              cursor={{ stroke: "#33465f", strokeWidth: 1 }}
                              content={({ active, payload, label }) => {
                                if (!active || !payload || payload.length === 0) return null;
                                return (
                                  <div className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs shadow-xl">
                                    <div className="mb-1 font-medium text-mist-100">{String(label ?? "")}</div>
                                    <div className="grid gap-0.5 text-mist-300">
                                      <span>Impressions: {formatNumber(Number(payload[0]?.payload?.impressions ?? 0))}</span>
                                      <span>
                                        Step completions:{" "}
                                        {formatNumber(Number(payload[0]?.payload?.stepCompletions ?? 0))}
                                      </span>
                                      <span>
                                        Completed: {formatNumber(Number(payload[0]?.payload?.completions ?? 0))}
                                      </span>
                                    </div>
                                  </div>
                                );
                              }}
                            />
                            <Area
                              type="monotone"
                              dataKey="impressions"
                              name="Impressions"
                              stroke="#34d399"
                              strokeWidth={2}
                              fill="url(#ogImpressions)"
                            />
                            <Area
                              type="monotone"
                              dataKey="stepCompletions"
                              name="Step completions"
                              stroke="#fbbf24"
                              strokeWidth={2}
                              fill="url(#ogStepCompletions)"
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-mist-500">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-brand-400" /> Impressions
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-signal-400" /> Step completions
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {worstDropOff && worstDropOff.dropOffs > 0 ? (
                <div className="flex items-start gap-3 rounded-xl border border-signal-500/25 bg-signal-500/[0.05] px-4 py-3">
                  <TrendingDown className="mt-0.5 size-4 shrink-0 text-signal-300" />
                  <p className="text-xs leading-relaxed text-mist-300">
                    <span className="font-medium text-signal-200">Biggest drop-off:</span>{" "}
                    <span className="font-medium text-mist-100">{worstDropOff.title}</span> loses{" "}
                    <span className="font-mono text-signal-200">{formatNumber(worstDropOff.dropOffs)}</span>{" "}
                    users ({formatPercent(worstDropOff.dropOffRate)}) before completing. Shorten the copy
                    or switch its trigger to a clearer click target.
                  </p>
                </div>
              ) : null}

              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle>Step drop-off table</CardTitle>
                  <CardDescription>
                    Per-step reach, completions, and drop-off for the last {days} days.
                  </CardDescription>
                </CardHeader>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[840px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-y border-ink-700/70 bg-ink-950/40 text-[11px] tracking-wide text-mist-500 uppercase">
                        <th className="px-5 py-3 font-medium">#</th>
                        <th className="px-4 py-3 font-medium">Step</th>
                        <th className="px-4 py-3 font-medium">Selector</th>
                        <th className="px-4 py-3 text-right font-medium">Reached</th>
                        <th className="px-4 py-3 text-right font-medium">Impressions</th>
                        <th className="px-4 py-3 text-right font-medium">Completed</th>
                        <th className="px-4 py-3 text-right font-medium">Drop-off</th>
                        <th className="px-5 py-3 font-medium">Step completion</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.steps.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-5 py-10 text-center text-sm text-mist-500">
                            This flow has no steps yet.
                          </td>
                        </tr>
                      ) : (
                        analytics.steps.map((row, index) => (
                          <tr
                            key={row.stepId}
                            className="border-b border-ink-800/70 transition-colors last:border-b-0 hover:bg-ink-800/30"
                          >
                            <td className="px-5 py-3.5 font-mono text-xs text-mist-500">
                              {String(index + 1).padStart(2, "0")}
                            </td>
                            <td className="max-w-[220px] px-4 py-3.5">
                              <div className="truncate font-medium text-mist-100">{row.title}</div>
                              <div className="mt-0.5 text-[11px] text-mist-500">
                                {formatPercent(row.reachRate)} reach · {formatPercent(row.completionRate)} complete
                              </div>
                            </td>
                            <td className="max-w-[220px] px-4 py-3.5">
                              <code className="block truncate rounded-md border border-ink-700/70 bg-ink-950/60 px-2 py-1 font-mono text-[11px] text-mist-300">
                                {row.cssSelector}
                              </code>
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-xs text-mist-200">
                              {formatNumber(row.reachedUsers)}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-xs text-mist-200">
                              {formatNumber(row.impressions)}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-xs text-mist-200">
                              {formatNumber(row.completions)}
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <span
                                className={cn(
                                  "font-mono text-xs",
                                  row.dropOffs > 0 ? "text-signal-300" : "text-mist-600",
                                )}
                              >
                                {formatNumber(row.dropOffs)}
                              </span>
                              <div className="text-[10px] text-mist-600">
                                {formatPercent(row.dropOffRate)}
                              </div>
                            </td>
                            <td className="w-[190px] px-5 py-3.5">
                              <div className="flex items-center gap-2.5">
                                <Progress
                                  value={row.completionRate}
                                  className="flex-1"
                                  indicatorClassName={cn(
                                    row.completionRate >= 70
                                      ? "bg-brand-500"
                                      : row.completionRate >= 40
                                        ? "bg-signal-500"
                                        : "bg-rose-400",
                                  )}
                                />
                                <span className="w-12 text-right font-mono text-[11px] text-mist-300">
                                  {formatPercent(row.completionRate)}
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          ) : loading ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((item) => (
                  <Skeleton key={item} className="h-32 rounded-2xl" />
                ))}
              </div>
              <div className="grid gap-6 xl:grid-cols-2">
                <Skeleton className="h-96 rounded-2xl" />
                <Skeleton className="h-96 rounded-2xl" />
              </div>
            </div>
          ) : (
            <Card className="flex flex-col items-center justify-center gap-2 p-12 text-center">
              <Loader2 className="size-5 animate-spin text-mist-500" />
              <p className="text-sm text-mist-500">Select a flow to load analytics.</p>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function loadedBadge(empty: boolean) {
  return (
    <Badge variant={empty ? "muted" : "default"}>
      {empty ? "0 started" : "Live data"}
    </Badge>
  );
}
