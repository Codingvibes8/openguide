"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Crosshair,
  ExternalLink,
  FileCode2,
  Loader2,
  MousePointerClick,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { describeElement, generateSelector } from "@openguide/ai-builder/selector";
import { isSafeSelector } from "@openguide/ai-builder/selector-safety";
import type { AiProvider, FlowStatus, FlowType, StepPlacement, TriggerNext } from "@openguide/db/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ApiClientError, apiFetch, apiSend, errorMessage } from "@/lib/api-client";
import {
  FLOW_TYPE_LABELS,
  PLACEMENT_LABELS,
  PROVIDER_LABELS,
  TRIGGER_LABELS,
  type FlowResponse,
  type FlowSummary,
  type GenerateAiResponse,
  type StepSummary,
  type StepsResponse,
} from "@/lib/client-types";
import { cn, formatNumber } from "@/lib/utils";

interface DraftStep {
  key: string;
  id?: string;
  cssSelector: string;
  title: string;
  bodyMarkdown: string;
  placement: StepPlacement;
  triggerNext: TriggerNext;
}

interface OverlayRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface HoverState extends OverlayRect {
  selector: string;
  label: string;
}

interface HighlightState extends OverlayRect {
  label: string;
}

interface PreviewTarget {
  src: string;
  sameOrigin: boolean;
}

const DEFAULT_PREVIEW = "/demo?og_preview=1";
const PLACEMENTS: readonly StepPlacement[] = ["top", "bottom", "left", "right"];
const TRIGGERS: readonly TriggerNext[] = ["next_btn", "click"];
const FLOW_TYPES: readonly FlowType[] = ["tour", "checklist", "tooltip", "banner"];
const PROVIDERS: readonly AiProvider[] = ["openai", "anthropic", "google"];
const MAX_STEPS_OPTIONS = [4, 6, 8] as const;

let draftCounter = 0;

function newDraftKey(): string {
  draftCounter += 1;
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `draft_${crypto.randomUUID()}`;
    }
  } catch {
    // Fall through to a counter-based id.
  }
  return `draft_${Date.now().toString(36)}_${draftCounter}`;
}

function draftsFromSteps(steps: readonly StepSummary[]): DraftStep[] {
  return steps.map((step) => ({
    key: newDraftKey(),
    id: step.id,
    cssSelector: step.cssSelector,
    title: step.title,
    bodyMarkdown: step.bodyMarkdown,
    placement: step.placement,
    triggerNext: step.triggerNext,
  }));
}

function draftIssue(draft: DraftStep, bannerFlow: boolean): string | null {
  if (!bannerFlow) {
    const selector = draft.cssSelector.trim();
    if (!selector) return "Add a CSS selector or pick a target on the preview.";
    if (!isSafeSelector(selector)) {
      return "Unsafe or unsupported selector. Use a tag, #id, .class, [attr=\"value\"], or :nth-of-type(...).";
    }
  }
  if (!draft.title.trim()) return "Add a title for this step.";
  return null;
}

function normalizePreview(raw: string): { input: string; target: PreviewTarget } | null {
  const value = raw.trim() || DEFAULT_PREVIEW;
  try {
    const url = new URL(value, window.location.origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const sameOrigin = url.origin === window.location.origin;
    const path = `${url.pathname}${url.search}${url.hash}`;
    return {
      input: sameOrigin ? path : url.toString(),
      target: { src: sameOrigin ? path : url.toString(), sameOrigin },
    };
  } catch {
    return null;
  }
}

function overlayRect(target: Element, iframe: HTMLIFrameElement, wrap: HTMLElement): OverlayRect {
  const frame = iframe.getBoundingClientRect();
  const box = wrap.getBoundingClientRect();
  const rect = target.getBoundingClientRect();
  return {
    top: frame.top - box.top + rect.top,
    left: frame.left - box.left + rect.left,
    width: rect.width,
    height: rect.height,
  };
}

function formatBytes(value: number): string {
  if (value < 1024) return `${value} B`;
  const kb = value / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function BuilderClient({ flowId }: { flowId: string }) {
  const [flow, setFlow] = useState<FlowSummary | null>(null);
  const [drafts, setDrafts] = useState<DraftStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const [previewInput, setPreviewInput] = useState(DEFAULT_PREVIEW);
  const [preview, setPreview] = useState<PreviewTarget>({ src: DEFAULT_PREVIEW, sameOrigin: true });
  const [reloadTick, setReloadTick] = useState(0);
  const [frameReady, setFrameReady] = useState(false);
  const [frameTick, setFrameTick] = useState(0);

  const [pickMode, setPickMode] = useState(false);
  const [hover, setHover] = useState<HoverState | null>(null);
  const [highlight, setHighlight] = useState<HighlightState | null>(null);
  const [missingTarget, setMissingTarget] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsName, setSettingsName] = useState("");
  const [settingsPattern, setSettingsPattern] = useState("");
  const [settingsType, setSettingsType] = useState<FlowType>("tour");
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);

  const [aiOpen, setAiOpen] = useState(false);
  const [aiSnapshot, setAiSnapshot] = useState("");
  const [aiGoal, setAiGoal] = useState("");
  const [aiProvider, setAiProvider] = useState<"default" | AiProvider>("default");
  const [aiMaxSteps, setAiMaxSteps] = useState("6");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<GenerateAiResponse | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const frameWrapRef = useRef<HTMLDivElement | null>(null);
  const selectedKeyRef = useRef<string | null>(null);
  const draftsRef = useRef<DraftStep[]>([]);

  useEffect(() => {
    selectedKeyRef.current = selectedKey;
  }, [selectedKey]);

  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);

  const loadFlow = useCallback(async (): Promise<void> => {
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    try {
      const payload = await apiFetch<FlowResponse>(`/api/flows/${flowId}`);
      const nextDrafts = draftsFromSteps(payload.flow.steps);
      setFlow(payload.flow);
      setDrafts(nextDrafts);
      setSelectedKey(nextDrafts[0]?.key ?? null);
      setDirty(false);
    } catch (caught) {
      if (caught instanceof ApiClientError && caught.status === 404) {
        setNotFound(true);
      } else {
        setLoadError(errorMessage(caught));
      }
    } finally {
      setLoading(false);
    }
  }, [flowId]);

  useEffect(() => {
    void loadFlow();
  }, [loadFlow]);

  const bannerFlow = flow?.type === "banner";
  const selectedDraft = useMemo(
    () => drafts.find((draft) => draft.key === selectedKey) ?? null,
    [drafts, selectedKey],
  );
  const selectedIndex = useMemo(
    () => drafts.findIndex((draft) => draft.key === selectedKey),
    [drafts, selectedKey],
  );

  const issues = useMemo(() => {
    const map = new Map<string, string>();
    for (const draft of drafts) {
      const issue = draftIssue(draft, bannerFlow);
      if (issue) map.set(draft.key, issue);
    }
    return map;
  }, [drafts, bannerFlow]);

  const highlightSelector = bannerFlow ? "" : (selectedDraft?.cssSelector.trim() ?? "");
  const selectedIssue = selectedDraft ? issues.get(selectedDraft.key) : undefined;
  const selectorValue = selectedDraft?.cssSelector.trim() ?? "";
  const selectorSafe = selectorValue.length > 0 && isSafeSelector(selectorValue);
  const selectorInvalid = selectorValue.length > 0 && !selectorSafe;
  const canPick = preview.sameOrigin && frameReady && !bannerFlow;
  const previewStatus = preview.sameOrigin ? "same-origin" : "cross-origin";
  const dirtyIssueCount = issues.size;

  const reloadPreview = useCallback((): void => {
    setFrameReady(false);
    setHover(null);
    setHighlight(null);
    setMissingTarget(false);
    setReloadTick((tick) => tick + 1);
  }, []);

  const handleFrameLoad = useCallback((): void => {
    setFrameReady(true);
    setFrameTick((tick) => tick + 1);
  }, []);

  function applyPreview(): void {
    const next = normalizePreview(previewInput);
    if (!next) {
      toast.error("Enter a valid http(s) URL or same-site path.");
      return;
    }
    setPreviewInput(next.input);
    setPreview(next.target);
    setPickMode(false);
    setHover(null);
    reloadPreview();
  }

  function togglePick(): void {
    if (!canPick) return;
    setPickMode((active) => {
      if (active) setHover(null);
      return !active;
    });
  }

  const handlePicked = useCallback(
    (selector: string, label: string): void => {
      const targetKey = selectedKeyRef.current;
      const hasTarget = targetKey !== null && draftsRef.current.some((draft) => draft.key === targetKey);
      setPickMode(false);
      setHover(null);
      if (targetKey !== null && hasTarget) {
        setDrafts((current) =>
          current.map((draft) =>
            draft.key === targetKey
              ? {
                  ...draft,
                  cssSelector: selector,
                  title: draft.title.trim() ? draft.title : label.slice(0, 120),
                }
              : draft,
          ),
        );
      } else {
        const draft: DraftStep = {
          key: newDraftKey(),
          cssSelector: selector,
          title: label.slice(0, 120),
          bodyMarkdown: "",
          placement: "bottom",
          triggerNext: "next_btn",
        };
        setDrafts((current) => [...current, draft]);
        setSelectedKey(draft.key);
      }
      setDirty(true);
      toast.success("Target captured", { description: selector });
    },
    [],
  );

  // Point-and-click capture inside the same-origin preview iframe.
  useEffect(() => {
    if (!pickMode || !frameReady || !preview.sameOrigin) return;
    const iframe = iframeRef.current;
    const wrap = frameWrapRef.current;
    if (!iframe || !wrap) return;
    let doc: Document | null = null;
    try {
      doc = iframe.contentDocument;
    } catch {
      doc = null;
    }
    if (!doc) return;
    const frameDoc = doc;
    const previousCursor = frameDoc.documentElement.style.cursor;
    frameDoc.documentElement.style.cursor = "crosshair";

    const onMove = (event: MouseEvent): void => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      setHover({
        ...overlayRect(target, iframe, wrap),
        selector: generateSelector(target),
        label: describeElement(target),
      });
    };
    const onClick = (event: MouseEvent): void => {
      event.preventDefault();
      event.stopPropagation();
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      handlePicked(generateSelector(target), describeElement(target));
    };
    const onLeave = (): void => setHover(null);

    frameDoc.addEventListener("mousemove", onMove, true);
    frameDoc.addEventListener("click", onClick, true);
    frameDoc.documentElement.addEventListener("mouseleave", onLeave);
    return () => {
      frameDoc.documentElement.style.cursor = previousCursor;
      frameDoc.removeEventListener("mousemove", onMove, true);
      frameDoc.removeEventListener("click", onClick, true);
      frameDoc.documentElement.removeEventListener("mouseleave", onLeave);
      setHover(null);
    };
  }, [pickMode, frameReady, frameTick, preview.sameOrigin, preview.src, handlePicked]);

  // Outline the selected step's target inside the preview and keep it in view.
  useEffect(() => {
    if (!frameReady || !preview.sameOrigin || bannerFlow || !highlightSelector) {
      setHighlight(null);
      setMissingTarget(false);
      return;
    }
    const iframe = iframeRef.current;
    const wrap = frameWrapRef.current;
    if (!iframe || !wrap) return;
    let doc: Document | null = null;
    let win: Window | null = null;
    try {
      doc = iframe.contentDocument;
      win = iframe.contentWindow;
    } catch {
      doc = null;
      win = null;
    }
    if (!doc || !win) return;
    const frameDoc = doc;
    const frameWin = win;

    const findElement = (): Element | null => {
      try {
        return frameDoc.querySelector(highlightSelector);
      } catch {
        return null;
      }
    };

    const element = findElement();
    if (!element) {
      setHighlight(null);
      setMissingTarget(true);
      return;
    }
    const initialRect = element.getBoundingClientRect();
    if (
      initialRect.top < 0 ||
      initialRect.bottom > frameWin.innerHeight ||
      initialRect.left < 0 ||
      initialRect.right > frameWin.innerWidth
    ) {
      try {
        element.scrollIntoView({ block: "center", inline: "nearest" });
      } catch {
        // Older engines or detached nodes — highlight still updates below.
      }
    }

    const label = selectedIndex >= 0 ? `Step ${selectedIndex + 1}` : "Selected";
    const update = (): void => {
      const current = findElement();
      if (!current) {
        setHighlight(null);
        setMissingTarget(true);
        return;
      }
      setHighlight({ ...overlayRect(current, iframe, wrap), label });
      setMissingTarget(false);
    };
    update();
    frameWin.addEventListener("scroll", update, true);
    frameWin.addEventListener("resize", update);
    window.addEventListener("resize", update);
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(update);
      observer.observe(wrap);
    }
    return () => {
      frameWin.removeEventListener("scroll", update, true);
      frameWin.removeEventListener("resize", update);
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [
    frameReady,
    frameTick,
    preview.sameOrigin,
    preview.src,
    highlightSelector,
    bannerFlow,
    selectedIndex,
  ]);

  function updateDraft(key: string, patch: Partial<DraftStep>): void {
    setDrafts((current) =>
      current.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)),
    );
    setDirty(true);
  }

  function addStep(): void {
    const draft: DraftStep = {
      key: newDraftKey(),
      cssSelector: "",
      title: "",
      bodyMarkdown: "",
      placement: "bottom",
      triggerNext: "next_btn",
    };
    setDrafts((current) => [...current, draft]);
    setSelectedKey(draft.key);
    setDirty(true);
  }

  function removeStep(key: string): void {
    const index = drafts.findIndex((draft) => draft.key === key);
    const next = drafts.filter((draft) => draft.key !== key);
    setDrafts(next);
    if (selectedKey === key) {
      const fallback = next[Math.min(index, next.length - 1)] ?? next[0] ?? null;
      setSelectedKey(fallback?.key ?? null);
    }
    setDirty(true);
  }

  function moveStep(index: number, delta: number): void {
    const target = index + delta;
    if (target < 0 || target >= drafts.length) return;
    const next = [...drafts];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(target, 0, item);
    setDrafts(next);
    setDirty(true);
  }

  async function saveSteps(): Promise<void> {
    if (!flow || saving) return;
    if (issues.size > 0) {
      const firstIssueKey = drafts.find((draft) => issues.has(draft.key))?.key;
      if (firstIssueKey) setSelectedKey(firstIssueKey);
      const firstMessage = issues.values().next().value;
      toast.error("Fix the step issues before saving", {
        description: typeof firstMessage === "string" ? firstMessage : undefined,
      });
      return;
    }
    setSaving(true);
    try {
      const payload = drafts.map((draft) => {
        const selector = draft.cssSelector.trim();
        return {
          ...(draft.id ? { id: draft.id } : {}),
          cssSelector: bannerFlow && !isSafeSelector(selector) ? "html > body" : selector,
          title: draft.title.trim(),
          bodyMarkdown: draft.bodyMarkdown,
          placement: draft.placement,
          triggerNext: draft.triggerNext,
        };
      });
      const result = await apiSend<StepsResponse>(`/api/flows/${flow.id}/steps`, "PUT", {
        steps: payload,
      });
      const nextDrafts: DraftStep[] = result.steps.map((step, index) => ({
        key: drafts[index]?.key ?? newDraftKey(),
        id: step.id,
        cssSelector: step.cssSelector,
        title: step.title,
        bodyMarkdown: step.bodyMarkdown,
        placement: step.placement,
        triggerNext: step.triggerNext,
      }));
      setFlow((current) => (current ? { ...current, steps: result.steps } : current));
      setDrafts(nextDrafts);
      setSelectedKey((current) =>
        nextDrafts.some((draft) => draft.key === current) ? current : (nextDrafts[0]?.key ?? null),
      );
      setDirty(false);
      toast.success("Steps saved", {
        description:
          result.steps.length > 0
            ? `${result.steps.length} step${result.steps.length === 1 ? "" : "s"} persisted.`
            : "This flow now has no steps and will not render in the widget.",
      });
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(next: boolean): Promise<void> {
    if (!flow || publishing) return;
    const status: FlowStatus = next ? "published" : "draft";
    setPublishing(true);
    try {
      const { flow: updated } = await apiSend<FlowResponse>(`/api/flows/${flow.id}`, "PATCH", {
        status,
      });
      setFlow((current) => (current ? { ...current, ...updated, steps: current.steps } : current));
      toast.success(next ? "Flow published" : "Flow moved to draft", {
        description: next
          ? "Matching visitors receive it from /api/v1/widget-config."
          : "Draft flows stay hidden from the widget.",
      });
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setPublishing(false);
    }
  }

  function openSettings(): void {
    if (!flow) return;
    setSettingsName(flow.name);
    setSettingsPattern(flow.urlPattern);
    setSettingsType(flow.type);
    setSettingsError(null);
    setSettingsOpen(true);
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!flow || settingsSaving) return;
    if (!settingsName.trim()) {
      setSettingsError("Give the flow a name.");
      return;
    }
    if (!settingsPattern.trim()) {
      setSettingsError("Add a URL pattern such as /app/* or *.");
      return;
    }
    setSettingsSaving(true);
    setSettingsError(null);
    try {
      const { flow: updated } = await apiSend<FlowResponse>(`/api/flows/${flow.id}`, "PATCH", {
        name: settingsName.trim(),
        urlPattern: settingsPattern.trim(),
        type: settingsType,
      });
      setFlow((current) =>
        current ? { ...current, ...updated, steps: current.steps } : current,
      );
      toast.success("Flow settings updated", {
        description: "Matching and widget rendering use the new settings immediately.",
      });
      setSettingsOpen(false);
    } catch (caught) {
      setSettingsError(errorMessage(caught));
    } finally {
      setSettingsSaving(false);
    }
  }

  function openAiDialog(): void {
    setAiError(null);
    setAiResult(null);
    setAiOpen(true);
  }

  function captureSnapshot(): void {
    if (!preview.sameOrigin) {
      setAiError("The preview is cross-origin. Paste the page HTML snapshot instead.");
      return;
    }
    const iframe = iframeRef.current;
    let html = "";
    try {
      html = iframe?.contentDocument?.documentElement?.outerHTML ?? "";
    } catch {
      html = "";
    }
    if (!html) {
      setAiError("Load the preview page first, or paste its HTML manually.");
      return;
    }
    setAiSnapshot(html);
    setAiError(null);
    toast.success("Snapshot captured", {
      description: `${html.length.toLocaleString()} characters — sanitized on the server before the model sees it.`,
    });
  }

  async function runAiGenerate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!flow || aiGenerating) return;
    if (!aiSnapshot.trim()) {
      setAiError("Load the preview page or paste its HTML snapshot first.");
      return;
    }
    setAiGenerating(true);
    setAiError(null);
    setAiResult(null);
    try {
      let pageUrl: string | undefined;
      if (preview.sameOrigin) {
        try {
          pageUrl = new URL(preview.src, window.location.origin).href;
        } catch {
          pageUrl = undefined;
        }
      }
      const payload = await apiSend<GenerateAiResponse>(
        `/api/flows/${flow.id}/generate-ai`,
        "POST",
        {
          snapshotHtml: aiSnapshot,
          goal: aiGoal.trim() || undefined,
          provider: aiProvider === "default" ? undefined : aiProvider,
          pageUrl,
          maxSteps: Number(aiMaxSteps),
          apply: true,
        },
      );
      setAiResult(payload);
      if (payload.applied && payload.steps.length > 0) {
        const nextDrafts = draftsFromSteps(payload.steps);
        setDrafts(nextDrafts);
        setSelectedKey(nextDrafts[0]?.key ?? null);
        setDirty(false);
        setFlow((current) => (current ? { ...current, steps: payload.steps } : current));
        toast.success(
          payload.source === "ai" ? "AI tour generated" : "Heuristic fallback generated",
          {
            description: `${PROVIDER_LABELS[payload.provider]} · ${payload.model} · ${payload.steps.length} step${payload.steps.length === 1 ? "" : "s"} saved.`,
          },
        );
      } else if (payload.steps.length === 0) {
        toast.warning("No steps were generated", {
          description: "Try a larger snapshot or describe the goal more specifically.",
        });
      }
    } catch (caught) {
      setAiError(errorMessage(caught));
    } finally {
      setAiGenerating(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-72" />
        </div>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
          <Skeleton className="h-[720px] rounded-2xl" />
          <div className="space-y-4">
            <Skeleton className="h-[300px] rounded-2xl" />
            <Skeleton className="h-[380px] rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <Card className="mx-auto max-w-lg p-10 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-xl border border-ink-700 bg-ink-900 text-mist-400">
          <MousePointerClick className="size-5" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-mist-50">Flow not found</h1>
        <p className="mt-1.5 text-sm text-mist-400">
          This flow may have been deleted or belongs to another deployment.
        </p>
        <Button asChild className="mt-5">
          <Link href="/flows">
            <ArrowLeft /> Back to flows
          </Link>
        </Button>
      </Card>
    );
  }

  if (loadError || !flow) {
    return (
      <Card className="mx-auto max-w-lg p-10 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-xl border border-red-500/25 bg-red-500/10 text-red-300">
          <AlertTriangle className="size-5" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-mist-50">Could not load this flow</h1>
        <p className="mt-1.5 text-sm text-mist-400">{loadError ?? "Flow unavailable."}</p>
        <div className="mt-5 flex justify-center gap-2">
          <Button variant="outline" onClick={() => void loadFlow()}>
            <RefreshCw /> Retry
          </Button>
          <Button asChild>
            <Link href="/flows">
              <ArrowLeft /> Back to flows
            </Link>
          </Button>
        </div>
      </Card>
    );
  }

  const when = selectedDraft?.triggerNext ?? "next_btn";

  return (
    <div className="space-y-5">
      <div className="og-rise flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link
            href="/flows"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-mist-400 transition-colors hover:text-mist-100"
          >
            <ArrowLeft className="size-3.5" /> All flows
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="truncate text-2xl font-semibold tracking-[-0.03em] text-mist-50">
              {flow.name}
            </h1>
            <Badge variant={flow.type === "tour" ? "default" : flow.type === "checklist" ? "signal" : flow.type === "tooltip" ? "sky" : "violet"}>
              {FLOW_TYPE_LABELS[flow.type]}
            </Badge>
            <Badge variant={flow.status === "published" ? "default" : "neutral"}>
              {flow.status === "published" ? "Published" : "Draft"}
            </Badge>
            {dirty ? <Badge variant="signal">Unsaved changes</Badge> : null}
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-mist-400">
            <span className="font-mono text-mist-300">{flow.urlPattern}</span>
            <span>·</span>
            <span>
              {drafts.length} step{drafts.length === 1 ? "" : "s"}
            </span>
            {bannerFlow ? (
              <>
                <span>·</span>
                <span>Banner steps render pinned to the top of the host page.</span>
              </>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-ink-700 bg-ink-900/70 px-3 text-xs font-medium text-mist-300">
            <Switch
              checked={flow.status === "published"}
              onCheckedChange={(checked) => void togglePublish(checked)}
              disabled={publishing}
              aria-label="Publish flow"
            />
            {publishing ? "Updating…" : flow.status === "published" ? "Published" : "Publish"}
          </label>
          <Button variant="outline" size="sm" onClick={openSettings}>
            <Settings2 /> Flow settings
          </Button>
          <Button variant="signal" size="sm" onClick={openAiDialog}>
            <Sparkles /> AI Generate
          </Button>
          <Button
            size="sm"
            onClick={() => void saveSteps()}
            disabled={!dirty || saving}
            title={dirtyIssueCount > 0 ? `${dirtyIssueCount} step issue${dirtyIssueCount === 1 ? "" : "s"} to fix` : undefined}
          >
            {saving ? <Loader2 className="animate-spin" /> : <Save />}
            Save steps
          </Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-4">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-ink-800/80 bg-ink-900/60 p-3">
              <Button
                size="sm"
                variant={pickMode ? "default" : "outline"}
                onClick={togglePick}
                disabled={!canPick}
                aria-pressed={pickMode}
                title={
                  bannerFlow
                    ? "Banner flows are pinned to the top of the page"
                    : !preview.sameOrigin
                      ? "Element picking requires a same-origin preview"
                      : undefined
                }
              >
                <Crosshair /> {pickMode ? "Picking… click an element" : "Pick element"}
              </Button>
              <div className="flex min-w-[220px] flex-1 items-center gap-1.5">
                <Input
                  value={previewInput}
                  onChange={(event) => setPreviewInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      applyPreview();
                    }
                  }}
                  placeholder={DEFAULT_PREVIEW}
                  className="h-8 font-mono text-xs"
                  aria-label="Preview URL"
                  spellCheck={false}
                />
                <Button size="sm" variant="secondary" onClick={applyPreview}>
                  Load
                </Button>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={reloadPreview}
                aria-label="Reload preview"
                title="Reload preview"
              >
                <RefreshCw />
              </Button>
              <a
                href={preview.src}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center justify-center rounded-lg px-2.5 text-mist-400 transition-colors hover:bg-ink-800 hover:text-mist-100"
                aria-label="Open preview in a new tab"
                title="Open preview in a new tab"
              >
                <ExternalLink className="size-4" />
              </a>
            </div>

            {pickMode ? (
              <div className="flex items-center gap-2 border-b border-brand-500/20 bg-brand-500/[0.07] px-3 py-2 text-xs text-brand-200">
                <Crosshair className="size-3.5 shrink-0" />
                {selectedDraft
                  ? `Click an element in the preview to set the selector for step ${selectedIndex + 1}.`
                  : "Click an element in the preview to create a new step."}
                <span className="ml-auto hidden font-mono text-[11px] text-mist-400 sm:inline">
                  {hover ? hover.selector : "Press Esc-free picking — click to capture"}
                </span>
              </div>
            ) : null}

            <div ref={frameWrapRef} className="relative overflow-hidden bg-ink-950">
              <iframe
                key={`${reloadTick}:${preview.src}`}
                ref={iframeRef}
                src={preview.src}
                title="Flow preview"
                onLoad={handleFrameLoad}
                className="block h-[660px] w-full border-0 bg-ink-950"
              />

              {highlight ? (
                <div
                  className="pointer-events-none absolute z-10 rounded-lg border-2 border-brand-400 bg-brand-400/10 shadow-[0_0_0_9999px_rgba(6,9,14,0.32)] transition-[top,left,width,height] duration-75"
                  style={{
                    top: highlight.top,
                    left: highlight.left,
                    width: highlight.width,
                    height: highlight.height,
                  }}
                >
                  <span className="absolute -top-6 left-0 rounded-md bg-brand-400 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-ink-950 uppercase shadow-lg">
                    {highlight.label}
                  </span>
                </div>
              ) : null}

              {hover && pickMode ? (
                <div
                  className="pointer-events-none absolute z-20 rounded-lg border-2 border-signal-400 bg-signal-400/10"
                  style={{
                    top: hover.top,
                    left: hover.left,
                    width: hover.width,
                    height: hover.height,
                  }}
                >
                  <span className="absolute -top-6 left-0 max-w-[360px] truncate rounded-md bg-signal-400 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-950 shadow-lg">
                    {hover.selector}
                  </span>
                </div>
              ) : null}

              {!pickMode && selectorSafe && missingTarget && !bannerFlow ? (
                <div className="pointer-events-none absolute top-3 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-signal-500/40 bg-ink-950/95 px-3 py-1.5 text-[11px] font-medium text-signal-200 shadow-xl">
                  No element matches <span className="font-mono">{selectorValue}</span> in this
                  preview
                </div>
              ) : null}

              {!frameReady ? (
                <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-ink-950/70 text-xs text-mist-400">
                  <Loader2 className="mr-2 size-4 animate-spin" /> Loading preview…
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-800/80 px-3 py-2.5 text-[11px] text-mist-500">
              <span className="inline-flex items-center gap-1.5">
                <MousePointerClick className="size-3.5" />
                {bannerFlow
                  ? "Banner steps render at the top of the page; selectors are ignored."
                  : preview.sameOrigin
                    ? "Point-and-click works on the same-origin preview. Load any page on this site to target it."
                    : "Cross-origin previews cannot be inspected — type selectors manually."}
              </span>
              <span className="font-mono text-mist-600">{previewStatus}</span>
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-signal-500/25 bg-signal-500/10 text-signal-300">
                <Sparkles className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-mist-100">Resilient selectors, or let AI draft the tour</div>
                <p className="mt-1 text-xs leading-relaxed text-mist-400">
                  Picked selectors prefer stable test attributes, IDs, and semantic anchors over
                  brittle structural paths. Or open <span className="text-mist-200">AI Generate</span>{" "}
                  to turn a sanitized snapshot of the preview page into validated, editable steps
                  using your workspace BYOK provider.
                </p>
              </div>
            </div>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card className="flex max-h-[350px] flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-ink-800/80 px-4 py-3">
              <div>
                <div className="text-sm font-semibold text-mist-50">Steps</div>
                <div className="text-[11px] text-mist-500">
                  {drafts.length} step{drafts.length === 1 ? "" : "s"} · click to edit
                  {dirtyIssueCount > 0 ? (
                    <span className="text-signal-300">
                      {" "}
                      · {dirtyIssueCount} issue{dirtyIssueCount === 1 ? "" : "s"}
                    </span>
                  ) : null}
                </div>
              </div>
              <Button size="sm" variant="secondary" onClick={addStep}>
                <Plus /> Add step
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {drafts.length === 0 ? (
                <div className="px-3 py-8 text-center">
                  <p className="text-sm text-mist-400">This flow has no steps yet.</p>
                  <p className="mt-1 text-xs text-mist-500">
                    Pick an element from the preview, add a step, or generate steps with AI.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <Button size="sm" variant="outline" onClick={togglePick} disabled={!canPick}>
                      <Crosshair /> Pick from preview
                    </Button>
                    <Button size="sm" variant="secondary" onClick={addStep}>
                      <Plus /> Add step
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  {drafts.map((draft, index) => {
                    const issue = issues.get(draft.key);
                    const active = draft.key === selectedKey;
                    return (
                      <div
                        key={draft.key}
                        className={cn(
                          "flex items-start gap-1.5 rounded-xl border p-1.5 transition-colors",
                          active
                            ? "border-brand-500/35 bg-brand-500/[0.06]"
                            : "border-transparent hover:border-ink-700 hover:bg-ink-800/50",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedKey(draft.key)}
                          className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 rounded-lg p-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-400/40"
                          aria-current={active ? "step" : undefined}
                        >
                          <span
                            className={cn(
                              "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold",
                              active ? "bg-brand-500 text-ink-950" : "bg-ink-700 text-mist-300",
                            )}
                          >
                            {index + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span
                                className={cn(
                                  "truncate text-sm font-medium",
                                  draft.title.trim() ? "text-mist-100" : "text-mist-500 italic",
                                )}
                              >
                                {draft.title.trim() || "Untitled step"}
                              </span>
                              {issue ? (
                                <AlertTriangle
                                  className="size-3.5 shrink-0 text-signal-400"
                                  aria-label={issue}
                                />
                              ) : null}
                            </span>
                            <span className="mt-0.5 block truncate font-mono text-[11px] text-mist-500">
                              {bannerFlow
                                ? "Top banner · selector ignored"
                                : draft.cssSelector.trim() || "No selector yet"}
                            </span>
                          </span>
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5 pt-1">
                          <button
                            type="button"
                            onClick={() => moveStep(index, -1)}
                            disabled={index === 0}
                            className="cursor-pointer rounded-md p-1 text-mist-500 transition-colors hover:bg-ink-700 hover:text-mist-100 disabled:pointer-events-none disabled:opacity-30"
                            aria-label={`Move step ${index + 1} up`}
                          >
                            <ChevronUp className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveStep(index, 1)}
                            disabled={index === drafts.length - 1}
                            className="cursor-pointer rounded-md p-1 text-mist-500 transition-colors hover:bg-ink-700 hover:text-mist-100 disabled:pointer-events-none disabled:opacity-30"
                            aria-label={`Move step ${index + 1} down`}
                          >
                            <ChevronDown className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeStep(draft.key)}
                            className="cursor-pointer rounded-md p-1 text-mist-500 transition-colors hover:bg-red-500/15 hover:text-red-300"
                            aria-label={`Delete step ${index + 1}`}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>

          <Card className="p-4">
            {selectedDraft ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-mist-50">
                      Step {selectedIndex + 1}
                    </div>
                    <div className="text-[11px] text-mist-500">
                      Edits stay local until you save steps.
                    </div>
                  </div>
                  {!bannerFlow ? (
                    <Button
                      size="sm"
                      variant={pickMode ? "default" : "outline"}
                      onClick={togglePick}
                      disabled={!canPick}
                    >
                      <Crosshair /> {pickMode ? "Picking…" : "Pick on page"}
                    </Button>
                  ) : null}
                </div>

                {bannerFlow ? (
                  <div className="rounded-lg border border-ink-700 bg-ink-900/60 px-3 py-2.5 text-[11px] leading-relaxed text-mist-400">
                    Banner flows render a fixed announcement bar at the top of the host page, so
                    there is no element selector to set. Title and body drive the banner content.
                  </div>
                ) : (
                  <div>
                    <Label htmlFor={`step-selector-${selectedDraft.key}`}>CSS selector</Label>
                    <Input
                      id={`step-selector-${selectedDraft.key}`}
                      value={selectedDraft.cssSelector}
                      onChange={(event) =>
                        updateDraft(selectedDraft.key, { cssSelector: event.target.value })
                      }
                      placeholder='[data-testid="create-project"]'
                      className="font-mono text-xs"
                      spellCheck={false}
                      autoComplete="off"
                    />
                    <p
                      className={cn(
                        "mt-1.5 text-[11px] leading-relaxed",
                        selectorInvalid || (selectorValue === "" && selectedIssue)
                          ? "text-signal-300"
                          : selectorSafe && missingTarget && frameReady
                            ? "text-signal-300"
                            : "text-mist-500",
                      )}
                    >
                      {selectorValue === ""
                        ? "Pick an element on the preview or type a selector."
                        : selectorInvalid
                          ? "Unsafe or unsupported selector. Use a tag, #id, .class, [attr=\"value\"], or :nth-of-type(...)."
                          : !frameReady
                            ? "Waiting for the preview to load…"
                            : !preview.sameOrigin
                              ? "Safe selector. Cross-origin previews cannot verify matches."
                              : missingTarget
                                ? "Safe selector, but nothing matches in the preview right now."
                                : "Safe selector · highlights the matching element in the preview."}
                    </p>
                  </div>
                )}

                <div>
                  <Label htmlFor={`step-title-${selectedDraft.key}`}>Title</Label>
                  <Input
                    id={`step-title-${selectedDraft.key}`}
                    value={selectedDraft.title}
                    onChange={(event) =>
                      updateDraft(selectedDraft.key, { title: event.target.value })
                    }
                    maxLength={120}
                    placeholder="Welcome to your workspace"
                  />
                </div>

                <div>
                  <Label htmlFor={`step-body-${selectedDraft.key}`}>Body (Markdown)</Label>
                  <Textarea
                    id={`step-body-${selectedDraft.key}`}
                    value={selectedDraft.bodyMarkdown}
                    onChange={(event) =>
                      updateDraft(selectedDraft.key, { bodyMarkdown: event.target.value })
                    }
                    maxLength={4000}
                    placeholder="Explain the next action. **Bold** and `code` are supported."
                    className="min-h-[112px] text-xs"
                  />
                  <p className="mt-1 text-right text-[10px] text-mist-600">
                    {selectedDraft.bodyMarkdown.length}/4000
                  </p>
                </div>

                {!bannerFlow ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor={`step-placement-${selectedDraft.key}`}>Placement</Label>
                      <Select
                        value={selectedDraft.placement}
                        onValueChange={(value) =>
                          updateDraft(selectedDraft.key, { placement: value as StepPlacement })
                        }
                      >
                        <SelectTrigger id={`step-placement-${selectedDraft.key}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PLACEMENTS.map((placement) => (
                            <SelectItem key={placement} value={placement}>
                              {PLACEMENT_LABELS[placement]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor={`step-trigger-${selectedDraft.key}`}>Advance when</Label>
                      <Select
                        value={when}
                        onValueChange={(value) =>
                          updateDraft(selectedDraft.key, { triggerNext: value as TriggerNext })
                        }
                      >
                        <SelectTrigger id={`step-trigger-${selectedDraft.key}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TRIGGERS.map((trigger) => (
                            <SelectItem key={trigger} value={trigger}>
                              {TRIGGER_LABELS[trigger]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ) : null}

                {selectedIssue ? (
                  <p className="flex items-start gap-2 rounded-lg border border-signal-500/25 bg-signal-500/[0.06] px-3 py-2 text-[11px] leading-relaxed text-signal-200">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                    {selectedIssue}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="py-8 text-center">
                <p className="text-sm text-mist-400">Select a step to edit it.</p>
                <p className="mt-1 text-xs text-mist-500">
                  Changes are buffered until you press Save steps.
                </p>
              </div>
            )}
          </Card>
        </div>
      </div>

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Flow settings</DialogTitle>
            <DialogDescription>
              Name the flow, choose where it appears, and pick its format.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void saveSettings(event)} className="space-y-4">
            <div>
              <Label htmlFor="flow-settings-name">Flow name</Label>
              <Input
                id="flow-settings-name"
                value={settingsName}
                onChange={(event) => setSettingsName(event.target.value)}
                maxLength={100}
                placeholder="Welcome tour"
              />
            </div>
            <div>
              <Label htmlFor="flow-settings-pattern">URL pattern</Label>
              <Input
                id="flow-settings-pattern"
                value={settingsPattern}
                onChange={(event) => setSettingsPattern(event.target.value)}
                maxLength={200}
                className="font-mono text-xs"
                placeholder="/app/* or *checkout*"
                spellCheck={false}
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-mist-500">
                Glob matching against the page URL: <code className="text-mist-300">/demo*</code>{" "}
                matches any path starting with /demo, while{" "}
                <code className="text-mist-300">*banner=1*</code> matches query strings too.
              </p>
            </div>
            <div>
              <Label htmlFor="flow-settings-type">Flow type</Label>
              <Select
                value={settingsType}
                onValueChange={(value) => setSettingsType(value as FlowType)}
              >
                <SelectTrigger id="flow-settings-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FLOW_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {FLOW_TYPE_LABELS[type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {settingsType === "banner" && flow.type !== "banner" ? (
                <p className="mt-1.5 text-[11px] text-signal-300">
                  Switching to Banner pins the first step as a top announcement bar; selectors are
                  ignored when rendered.
                </p>
              ) : null}
            </div>
            {settingsError ? (
              <p className="rounded-lg border border-red-500/25 bg-red-500/[0.06] px-3 py-2 text-xs text-red-300">
                {settingsError}
              </p>
            ) : null}
            <DialogFooter>
              <Button variant="ghost" onClick={() => setSettingsOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={settingsSaving}>
                {settingsSaving ? <Loader2 className="animate-spin" /> : <Save />}
                Save settings
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={aiOpen} onOpenChange={setAiOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="size-4 text-signal-400" /> AI Generate from Snapshot
            </DialogTitle>
            <DialogDescription>
              Capture the preview DOM or paste HTML. The server strips scripts, styles, hidden
              elements, and PII before asking your workspace BYOK provider for Zod-validated
              steps. API keys never reach the browser.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void runAiGenerate(event)} className="space-y-4">
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <Label className="mb-0" htmlFor="ai-snapshot">
                  Page snapshot (HTML)
                </Label>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="outline" onClick={captureSnapshot}>
                    <FileCode2 /> Capture from preview
                  </Button>
                  {aiSnapshot ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setAiSnapshot("");
                        setAiResult(null);
                        setAiError(null);
                      }}
                    >
                      Clear
                    </Button>
                  ) : null}
                </div>
              </div>
              <Textarea
                id="ai-snapshot"
                value={aiSnapshot}
                onChange={(event) => setAiSnapshot(event.target.value)}
                placeholder="<main><h1>Dashboard</h1><button data-testid=&quot;create-project&quot;>New project</button>…</main>"
                className="max-h-56 min-h-32 font-mono text-[11px]"
                spellCheck={false}
              />
              <p className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-mist-500">
                <span>
                  Sanitized before the model sees it — scripts, styles, hidden nodes, and PII are
                  removed.
                </span>
                <span className="font-mono text-mist-600">
                  {aiSnapshot.length.toLocaleString()} chars
                </span>
              </p>
            </div>

            <div>
              <Label htmlFor="ai-goal">Goal (optional)</Label>
              <Input
                id="ai-goal"
                value={aiGoal}
                onChange={(event) => setAiGoal(event.target.value)}
                maxLength={400}
                placeholder="Guide a new admin to create their first project"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="ai-provider">Provider</Label>
                <Select
                  value={aiProvider}
                  onValueChange={(value) => setAiProvider(value as "default" | AiProvider)}
                >
                  <SelectTrigger id="ai-provider">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">Workspace default</SelectItem>
                    {PROVIDERS.map((provider) => (
                      <SelectItem key={provider} value={provider}>
                        {PROVIDER_LABELS[provider]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="mt-1 text-[11px] text-mist-500">
                  Add or rotate BYOK keys in{" "}
                  <Link href="/settings" className="text-brand-300 hover:underline">
                    Settings → AI keys
                  </Link>
                  .
                </p>
              </div>
              <div>
                <Label htmlFor="ai-max-steps">Maximum steps</Label>
                <Select value={aiMaxSteps} onValueChange={setAiMaxSteps}>
                  <SelectTrigger id="ai-max-steps">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MAX_STEPS_OPTIONS.map((count) => (
                      <SelectItem key={count} value={String(count)}>
                        {count} steps
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="mt-1 text-[11px] text-mist-500">
                  Steps are validated against safe selectors and saved automatically.
                </p>
              </div>
            </div>

            {dirty ? (
              <p className="flex items-start gap-2 rounded-lg border border-signal-500/25 bg-signal-500/[0.06] px-3 py-2 text-[11px] leading-relaxed text-signal-200">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                You have unsaved local edits. Generating replaces this editor&apos;s step list with
                the saved generation result.
              </p>
            ) : null}

            {aiError ? (
              <div className="rounded-lg border border-red-500/25 bg-red-500/[0.06] px-3 py-2 text-xs text-red-300">
                {aiError}{" "}
                <Link href="/settings" className="font-medium text-red-200 underline underline-offset-2">
                  Open Settings → AI keys
                </Link>
              </div>
            ) : null}

            {aiResult ? (
              <div className="space-y-2.5 rounded-xl border border-brand-500/25 bg-brand-500/[0.05] p-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={aiResult.source === "ai" ? "default" : "signal"}>
                    {aiResult.source === "ai" ? "AI generated" : "Heuristic fallback"}
                  </Badge>
                  <span className="text-mist-400">
                    {PROVIDER_LABELS[aiResult.provider]} ·{" "}
                    <span className="font-mono text-mist-300">{aiResult.model}</span>
                  </span>
                  {aiResult.applied ? (
                    <span className="text-[11px] text-brand-200">
                      {aiResult.steps.length} step{aiResult.steps.length === 1 ? "" : "s"} saved
                    </span>
                  ) : null}
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-mist-400 sm:grid-cols-3">
                  <span>Input: {formatBytes(aiResult.sanitized.inputBytes)}</span>
                  <span>Sanitized: {formatBytes(aiResult.sanitized.outputBytes)}</span>
                  <span>Elements kept: {formatNumber(aiResult.sanitized.elements)}</span>
                  <span>Removed: {formatNumber(aiResult.sanitized.removedElements)}</span>
                  <span>PII redactions: {formatNumber(aiResult.sanitized.redactions)}</span>
                  <span>Truncated: {aiResult.sanitized.truncated ? "yes" : "no"}</span>
                </div>
                {aiResult.applied && aiResult.steps.length > 0 ? (
                  <p className="text-[11px] leading-relaxed text-brand-200">
                    Close this dialog to review and edit the generated steps. Publish the flow when
                    you are ready.
                  </p>
                ) : null}
                {aiResult.warnings.length > 0 ? (
                  <ul className="list-disc space-y-0.5 pl-4 text-[11px] leading-relaxed text-signal-200">
                    {aiResult.warnings.map((warning, index) => (
                      <li key={index}>{warning}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}

            <DialogFooter>
              <Button variant="ghost" onClick={() => setAiOpen(false)}>
                Close
              </Button>
              <Button type="submit" variant="signal" disabled={aiGenerating || !aiSnapshot.trim()}>
                {aiGenerating ? <Loader2 className="animate-spin" /> : <Sparkles />}
                {aiGenerating ? "Generating…" : "Generate steps"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
