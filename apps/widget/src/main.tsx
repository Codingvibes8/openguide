import { render } from "preact";
import type { WidgetConfigResponse } from "@openguide/db/types";
import { App } from "./app";
import { readScriptConfig } from "./env";
import { createStore } from "./storage";
import { createEventTransport } from "./transport";

/**
 * Boot sequence. `script` MUST be captured synchronously at module evaluation
 * (`document.currentScript`) and passed in before any await.
 */
export async function boot(script: HTMLScriptElement | null): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const storage = createStore();
  const settings = readScriptConfig(script, window.location.origin);
  if (!settings) return;

  const endpoint = new URL("/api/v1/widget-config", settings.apiBase);
  endpoint.searchParams.set("key", settings.publicKey);
  endpoint.searchParams.set("url", window.location.href);
  endpoint.searchParams.set("traits", JSON.stringify(settings.traits));

  let config: WidgetConfigResponse;
  try {
    const response = await fetch(endpoint.toString(), {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      headers: { accept: "application/json" },
    });
    if (!response.ok) return;
    const payload: unknown = await response.json();
    if (!isWidgetConfig(payload)) return;
    config = payload;
  } catch {
    // Network error, blocked origin, or malformed response — stay silent.
    return;
  }

  if (config.flows.length === 0) return;

  const host = document.createElement("div");
  host.setAttribute("data-openguide", "root");
  host.style.cssText = "all:initial";
  document.documentElement.appendChild(host);
  const shadow = host.attachShadow({ mode: "open" });

  const transport = createEventTransport({
    apiBase: settings.apiBase,
    publicKey: settings.publicKey,
    endUserId: settings.userId,
  });

  render(<App config={config} transport={transport} storage={storage} />, shadow);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Minimal structural validation so a misbehaving server cannot crash the host page. */
function isWidgetConfig(value: unknown): value is WidgetConfigResponse {
  if (!isRecord(value)) return false;
  if (!isRecord(value.project) || typeof value.project.name !== "string") return false;
  if (!isRecord(value.project.theme)) return false;
  if (!Array.isArray(value.flows)) return false;
  return value.flows.every((flow) => {
    if (!isRecord(flow)) return false;
    if (typeof flow.id !== "string" || typeof flow.type !== "string" || !Array.isArray(flow.steps)) return false;
    return flow.steps.every(
      (step) =>
        isRecord(step) &&
        typeof step.id === "string" &&
        typeof step.cssSelector === "string" &&
        typeof step.title === "string" &&
        typeof step.bodyMarkdown === "string" &&
        typeof step.placement === "string" &&
        typeof step.triggerNext === "string",
    );
  });
}

// `document.currentScript` is only readable during synchronous execution.
const currentScript = typeof document !== "undefined" ? (document.currentScript as HTMLScriptElement | null) : null;
void boot(currentScript);
