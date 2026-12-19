import { useCallback, useEffect, useState } from "preact/hooks";
import type { WidgetConfigResponse } from "@openguide/db/types";
import { Banner } from "./banner";
import { Checklist } from "./checklist";
import { GuidedFlow } from "./guided";
import { createStore, doneKey, type KeyValueStore } from "./storage";
import { BASE_CSS, themeStyles } from "./styles";
import type { EventTransport } from "./transport";

export interface AppProps {
  config: WidgetConfigResponse;
  transport: EventTransport;
  storage: KeyValueStore;
}

/**
 * Renders at most one focus flow (tour or tooltip). Checklists and banners wait
 * until the focus flow is finished so overlays never fight for attention.
 */
export function App({ config, transport, storage }: AppProps) {
  const [finished, setFinished] = useState<string[]>(() =>
    config.flows.filter((flow) => storage.get(doneKey(flow.id)) !== null).map((flow) => flow.id),
  );

  // Flush any queued events if the widget is unmounted for any reason.
  useEffect(() => () => transport.dispose(), [transport]);

  const resolve = useCallback(
    (flowId: string) => {
      storage.set(doneKey(flowId), "1");
      setFinished((previous) => (previous.includes(flowId) ? previous : [...previous, flowId]));
    },
    [storage],
  );

  const available = config.flows.filter((flow) => flow.steps.length > 0 && !finished.includes(flow.id));
  const focus = available.find((flow) => flow.type === "tour") ?? available.find((flow) => flow.type === "tooltip");
  const banner = focus ? undefined : available.find((flow) => flow.type === "banner");
  const checklist = focus ? undefined : available.find((flow) => flow.type === "checklist");

  const styles = themeStyles(config.project.theme) + BASE_CSS;
  if (!focus && !banner && !checklist) return null;

  return (
    <div class="og">
      <style>{styles}</style>
      {focus?.type === "tour" ? (
        <GuidedFlow key={focus.id} flow={focus} transport={transport} onResolve={resolve} mode="tour" />
      ) : null}
      {focus?.type === "tooltip" ? (
        <GuidedFlow key={focus.id} flow={focus} transport={transport} onResolve={resolve} mode="tooltip" />
      ) : null}
      {banner ? <Banner key={banner.id} flow={banner} transport={transport} onResolve={resolve} /> : null}
      {checklist ? (
        <Checklist key={checklist.id} flow={checklist} transport={transport} storage={storage} onResolve={resolve} />
      ) : null}
    </div>
  );
}

export function createDefaultStore(): KeyValueStore {
  return createStore();
}
