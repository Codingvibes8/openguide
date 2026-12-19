import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { WidgetFlow } from "@openguide/db/types";
import { useFloating, useRect, useTarget } from "./dom";
import { Markdown } from "./markdown";
import type { EventTransport } from "./transport";

export interface GuidedFlowProps {
  flow: WidgetFlow;
  transport: EventTransport;
  onResolve: (flowId: string) => void;
  mode: "tour" | "tooltip";
}

const SPOT_PAD = 6;

/**
 * Tour (spotlight + blockers + anchored popover) and tooltip (highlight ring +
 * anchored callout) share the same step machine and Floating UI positioning.
 */
export function GuidedFlow({ flow, transport, onResolve, mode }: GuidedFlowProps) {
  const [index, setIndex] = useState(0);
  const step = flow.steps[Math.min(index, flow.steps.length - 1)];
  const total = flow.steps.length;
  const isLast = index >= total - 1;

  const target = useTarget(step?.cssSelector ?? "", Boolean(step));
  const rect = useRect(target);
  const popRef = useRef<HTMLDivElement | null>(null);
  const position = useFloating(target, popRef, step?.placement ?? "bottom");

  const resolvedRef = useRef(false);
  const advancedRef = useRef<string | null>(null);
  const seenRef = useRef<string>("");
  const advanceRef = useRef<() => void>(() => undefined);
  const dismissRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!step) return;
    if (seenRef.current === step.id) return;
    seenRef.current = step.id;
    transport.push({ flowId: flow.id, stepId: step.id, eventType: "impression" });
  }, [step, flow.id, transport]);

  const dismiss = (): void => {
    if (!step || resolvedRef.current) return;
    resolvedRef.current = true;
    transport.push({ flowId: flow.id, stepId: step.id, eventType: "dismissed" });
    onResolve(flow.id);
  };

  const advance = (): void => {
    if (!step || resolvedRef.current) return;
    if (advancedRef.current === step.id) return;
    advancedRef.current = step.id;
    transport.push({ flowId: flow.id, stepId: step.id, eventType: "step_completed" });
    if (isLast) {
      resolvedRef.current = true;
      transport.push({ flowId: flow.id, stepId: step.id, eventType: "completed" });
      onResolve(flow.id);
      return;
    }
    setIndex((current) => Math.min(current + 1, total - 1));
  };

  advanceRef.current = advance;
  dismissRef.current = dismiss;

  // `triggerNext: "click"` advances when the highlighted target is clicked.
  useEffect(() => {
    if (!step || step.triggerNext !== "click" || !target) return;
    const onClick = (event: Event): void => {
      event.preventDefault();
      advanceRef.current();
    };
    target.addEventListener("click", onClick, true);
    return () => target.removeEventListener("click", onClick, true);
  }, [step, target]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") dismissRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!step) return null;

  const clickOnTarget = step.triggerNext === "click" && Boolean(target);
  const showButton = !clickOnTarget;
  const buttonLabel = isLast ? (mode === "tour" ? "Finish tour" : "Got it") : "Next";

  // Popover positioning: anchored through Floating UI when the target exists,
  // otherwise centered as a safe fallback so the flow never gets stuck.
  let popoverStyle: JSX.CSSProperties | undefined;
  if (target) {
    popoverStyle =
      position && position.reference === target
        ? { left: Math.round(position.x), top: Math.round(position.y) }
        : { visibility: "hidden" };
  }

  const hasRect = Boolean(target && rect);
  let overlays: JSX.Element | null = null;
  if (target && rect) {
    const pad = mode === "tour" ? SPOT_PAD : 4;
    const top = rect.top - pad;
    const left = rect.left - pad;
    const width = rect.width + pad * 2;
    const height = rect.height + pad * 2;
    const blocks: JSX.CSSProperties[] = [
      { top: 0, left: 0, right: 0, height: Math.max(0, top) },
      { top: Math.max(0, top + height), left: 0, right: 0, bottom: 0 },
      { top: Math.max(0, top), left: 0, width: Math.max(0, left), height },
      { top: Math.max(0, top), left: Math.max(0, left + width), right: 0, height },
    ];
    overlays = (
      <>
        <div
          class={`spot ${mode === "tour" ? "dim" : "ring"}`}
          style={{ top, left, width, height, borderRadius: Math.min(14, Math.max(8, (step.placement === "left" || step.placement === "right" ? 10 : 10))) }}
        />
        {mode === "tour" ? blocks.map((style) => <div class="block" style={style} />) : null}
      </>
    );
  } else if (mode === "tour") {
    overlays = <div class="veil" />;
  }

  return (
    <>
      {overlays}
      <div
        ref={popRef}
        class={`card${hasRect ? "" : " center"}`}
        style={popoverStyle}
        role="dialog"
        aria-modal={mode === "tour" ? "true" : undefined}
        aria-label={step.title}
      >
        <div class="head">
          <span class="eyebrow">
            <i />
            {mode === "tour" ? `Step ${index + 1} of ${total}` : "Quick tip"}
          </span>
          <button type="button" class="x" aria-label={mode === "tour" ? "Skip tour" : "Dismiss tip"} onClick={dismiss}>
            ×
          </button>
        </div>
        <h3>{step.title}</h3>
        <Markdown text={step.bodyMarkdown} />
        {clickOnTarget ? (
          <div class="hint" role="status">
            <i />
            Click the highlighted element to continue.
          </div>
        ) : null}
        <div class="foot">
          <div class="dots" aria-hidden="true">
            {mode === "tour"
              ? flow.steps.map((item, dotIndex) => <i class={dotIndex === index ? "on" : ""} />)
              : null}
          </div>
          <div class="actions">
            {clickOnTarget ? (
              <button type="button" class="skip" onClick={dismiss}>
                {mode === "tour" ? "Skip tour" : "Dismiss"}
              </button>
            ) : null}
            {showButton ? (
              <button type="button" class={`btn${mode === "tooltip" ? " amber" : ""}`} onClick={advance}>
                {buttonLabel}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}
