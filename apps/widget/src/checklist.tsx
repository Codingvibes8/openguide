import { useEffect, useRef, useState } from "preact/hooks";
import type { WidgetFlow } from "@openguide/db/types";
import type { KeyValueStore } from "./storage";
import { checklistKey } from "./storage";
import type { EventTransport } from "./transport";

export interface ChecklistProps {
  flow: WidgetFlow;
  transport: EventTransport;
  storage: KeyValueStore;
  onResolve: (flowId: string) => void;
}

function loadCompleted(flow: WidgetFlow, storage: KeyValueStore): string[] {
  const raw = storage.get(checklistKey(flow.id));
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = new Set(flow.steps.map((step) => step.id));
    return parsed.filter((id): id is string => typeof id === "string" && valid.has(id));
  } catch {
    return [];
  }
}

/** Docked progress card for `checklist` flows. Progress persists per flow. */
export function Checklist({ flow, transport, storage, onResolve }: ChecklistProps) {
  const [completed, setCompleted] = useState<string[]>(() => loadCompleted(flow, storage));
  const completedSet = new Set(completed);
  const remaining = flow.steps.filter((step) => !completedSet.has(step.id));
  const current = remaining[0];
  const resolvedRef = useRef(false);
  const seenRef = useRef<string>("");

  useEffect(() => {
    if (!current || seenRef.current === current.id) return;
    seenRef.current = current.id;
    transport.push({ flowId: flow.id, stepId: current.id, eventType: "impression" });
  }, [current, flow.id, transport]);

  const persist = (next: string[]): void => {
    storage.set(checklistKey(flow.id), JSON.stringify(next));
  };

  const dismiss = (): void => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    transport.push({ flowId: flow.id, stepId: current?.id ?? null, eventType: "dismissed" });
    onResolve(flow.id);
  };

  const toggle = (stepId: string): void => {
    if (resolvedRef.current) return;
    const nowCompleted = completedSet.has(stepId);
    if (nowCompleted) {
      // Unchecking is allowed while the checklist is still open; progress rewinds.
      const next = completed.filter((id) => id !== stepId);
      setCompleted(next);
      persist(next);
      return;
    }
    const next = [...completed, stepId];
    const step = flow.steps.find((item) => item.id === stepId);
    transport.push({ flowId: flow.id, stepId, eventType: "step_completed" });
    setCompleted(next);
    persist(next);
    const allDone = flow.steps.every((item) => next.includes(item.id));
    if (allDone) {
      resolvedRef.current = true;
      transport.push({ flowId: flow.id, stepId: step?.id ?? null, eventType: "completed" });
      onResolve(flow.id);
    }
  };

  const total = flow.steps.length;
  const doneCount = flow.steps.filter((step) => completedSet.has(step.id)).length;
  const percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  return (
    <aside class="check" role="complementary" aria-label={flow.name}>
      <div class="check-head">
        <div>
          <span class="eyebrow">
            <i />
            Getting started
          </span>
          <h3>{flow.name}</h3>
          <p class="check-sub">
            <b>{doneCount}</b> of {total} steps complete
          </p>
          <div class="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Checklist progress">
            <i style={{ width: `${percent}%` }} />
          </div>
        </div>
        <button type="button" class="x" aria-label="Dismiss checklist" onClick={dismiss}>
          ×
        </button>
      </div>
      <div class="items">
        {flow.steps.map((step) => {
          const done = completedSet.has(step.id);
          return (
            <button
              type="button"
              class={`item${done ? " done" : ""}`}
              aria-pressed={done}
              onClick={() => toggle(step.id)}
            >
              <span class="tick" aria-hidden="true">
                {done ? "✓" : ""}
              </span>
              <span>
                <span class="it">{step.title}</span>
                <span class="ib">{step.bodyMarkdown}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div class="check-foot">
        <span>Saved automatically</span>
        <span>
          <b>{percent}%</b> done
        </span>
      </div>
    </aside>
  );
}
