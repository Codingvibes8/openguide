import { useEffect, useRef } from "preact/hooks";
import type { WidgetFlow } from "@openguide/db/types";
import { Markdown } from "./markdown";
import type { EventTransport } from "./transport";

export interface BannerProps {
  flow: WidgetFlow;
  transport: EventTransport;
  onResolve: (flowId: string) => void;
}

/** Top or bottom announcement bar for `banner` flows. */
export function Banner({ flow, transport, onResolve }: BannerProps) {
  const step = flow.steps[0];
  const resolvedRef = useRef(false);
  const seenRef = useRef(false);

  useEffect(() => {
    if (!step || seenRef.current) return;
    seenRef.current = true;
    transport.push({ flowId: flow.id, stepId: step.id, eventType: "impression" });
  }, [flow.id, step, transport]);

  if (!step) return null;

  const dismiss = (): void => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    transport.push({ flowId: flow.id, stepId: step.id, eventType: "dismissed" });
    onResolve(flow.id);
  };

  const acknowledge = (): void => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    transport.push({ flowId: flow.id, stepId: step.id, eventType: "step_completed" });
    transport.push({ flowId: flow.id, stepId: step.id, eventType: "completed" });
    onResolve(flow.id);
  };

  const position = step.placement === "bottom" ? "bottom" : "top";

  return (
    <div class={`banner ${position}`} role="region" aria-label={step.title}>
      <div class="banner-inner">
        <span class="badge">What's new</span>
        <span class="banner-copy">
          <strong>{step.title}</strong>
          <Markdown text={step.bodyMarkdown} inline />
        </span>
        <button type="button" class="btn amber" onClick={acknowledge}>
          {step.triggerNext === "click" ? "Got it" : "Nice, thanks"}
        </button>
        <button type="button" class="x" aria-label="Dismiss announcement" onClick={dismiss}>
          ×
        </button>
      </div>
    </div>
  );
}
