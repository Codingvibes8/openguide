import type { EventType } from "@openguide/db/types";

export interface WidgetEvent {
  flowId: string;
  stepId?: string | null;
  eventType: EventType;
}

export interface EventTransportOptions {
  apiBase: string;
  publicKey: string;
  endUserId: string;
  fetchImpl?: typeof fetch;
  sendBeacon?: (url: string, data: BodyInit) => boolean;
  batchSize?: number;
  flushMs?: number;
  /** Attach pagehide/visibilitychange listeners and a periodic flush timer. */
  autoFlush?: boolean;
}

export interface EventTransport {
  push(event: WidgetEvent): void;
  /** Send everything queued now. `preferBeacon` uses sendBeacon when available. */
  flush(preferBeacon?: boolean): void;
  /** Flush, remove listeners, and stop timers. */
  dispose(): void;
  pending(): number;
}

const DEFAULT_BATCH_SIZE = 12;
const DEFAULT_FLUSH_MS = 1500;
const DEFAULT_BEACON_LIMIT = 60_000;

/**
 * Batched analytics sender. The payload intentionally uses a CORS-safelisted
 * `text/plain` content type so `sendBeacon` on pagehide does not need a
 * preflight; the API parses the body as JSON.
 */
export function createEventTransport(options: EventTransportOptions): EventTransport {
  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  const flushMs = options.flushMs ?? DEFAULT_FLUSH_MS;
  const endpoint = `${options.apiBase}/api/v1/events`;
  let queue: WidgetEvent[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;

  const getFetch = (): typeof fetch => options.fetchImpl ?? globalThis.fetch.bind(globalThis);

  const getBeacon = (): ((url: string, data: BodyInit) => boolean) | undefined => {
    if (options.sendBeacon) return options.sendBeacon;
    const nav = globalThis.navigator as (Navigator & { sendBeacon?: (url: string, data: BodyInit) => boolean }) | undefined;
    return nav?.sendBeacon ? nav.sendBeacon.bind(nav) : undefined;
  };

  const clearTimer = (): void => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  const encode = (events: WidgetEvent[]): string =>
    JSON.stringify({ key: options.publicKey, endUserId: options.endUserId, events });

  const schedule = (): void => {
    if (timer !== undefined || disposed) return;
    timer = setTimeout(() => {
      timer = undefined;
      flush(false);
    }, flushMs);
  };

  const flush = (preferBeacon = false): void => {
    clearTimer();
    if (queue.length === 0) return;
    const batch = queue;
    queue = [];
    const payload = encode(batch);

    if (preferBeacon && payload.length <= DEFAULT_BEACON_LIMIT) {
      const beacon = getBeacon();
      if (beacon) {
        try {
          const blob = new Blob([payload], { type: "text/plain;charset=UTF-8" });
          if (beacon(endpoint, blob)) return;
        } catch {
          // fall through to fetch
        }
      }
    }

    try {
      const request = getFetch()(endpoint, {
        method: "POST",
        body: payload,
        headers: { "content-type": "text/plain;charset=UTF-8" },
        keepalive: true,
        mode: "cors",
        credentials: "omit",
      });
      if (request && typeof request.catch === "function") {
        request.catch(() => {
          // Re-queue on network failure (bounded so a permanently offline page
          // cannot grow the queue without limit).
          if (queue.length < batchSize * 4) queue = [...batch, ...queue];
        });
      }
    } catch {
      // Network layer threw synchronously — best effort only.
    }
  };

  const push = (event: WidgetEvent): void => {
    if (disposed) return;
    queue.push(event);
    if (queue.length >= batchSize) {
      flush(false);
      return;
    }
    schedule();
  };

  const onVisibility = (): void => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") flush(true);
  };
  const onPageHide = (): void => flush(true);

  if (options.autoFlush !== false) {
    if (typeof window !== "undefined") window.addEventListener("pagehide", onPageHide);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
  }

  const dispose = (): void => {
    if (disposed) return;
    flush(true);
    disposed = true;
    clearTimer();
    if (typeof window !== "undefined") window.removeEventListener("pagehide", onPageHide);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
  };

  return {
    push,
    flush,
    dispose,
    pending: () => queue.length,
  };
}
