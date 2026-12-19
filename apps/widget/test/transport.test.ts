import { describe, expect, it, vi } from "vitest";
import { createStore } from "../src/storage";
import { createEventTransport, type WidgetEvent } from "../src/transport";

const event = (flowId: string): WidgetEvent => ({ flowId, stepId: "step-1", eventType: "impression" });

function fetchSpy() {
  return vi.fn(async (_url: string, _init: RequestInit) => new Response("{}", { status: 202 }));
}

describe("createEventTransport", () => {
  it("batches events and posts JSON as text/plain with keepalive", async () => {
    const fetchImpl = fetchSpy();
    const transport = createEventTransport({
      apiBase: "https://api.test",
      publicKey: "pk_demo",
      endUserId: "u_hashed",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      autoFlush: false,
      batchSize: 2,
    });

    transport.push(event("flow-1"));
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(transport.pending()).toBe(1);

    transport.push({ flowId: "flow-1", stepId: null, eventType: "completed" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(transport.pending()).toBe(0);

    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.test/api/v1/events");
    expect(init.method).toBe("POST");
    expect(init.keepalive).toBe(true);
    expect(init.headers).toEqual({ "content-type": "text/plain;charset=UTF-8" });
    expect(JSON.parse(String(init.body))).toEqual({
      key: "pk_demo",
      endUserId: "u_hashed",
      events: [
        { flowId: "flow-1", stepId: "step-1", eventType: "impression" },
        { flowId: "flow-1", stepId: null, eventType: "completed" },
      ],
    });
  });

  it("flushes on demand and can prefer sendBeacon for pagehide", () => {
    const fetchImpl = fetchSpy();
    const sendBeacon = vi.fn((_url: string, _data: BodyInit) => true);
    const transport = createEventTransport({
      apiBase: "https://api.test",
      publicKey: "pk_demo",
      endUserId: "u_1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      sendBeacon,
      autoFlush: false,
    });

    transport.push(event("flow-1"));
    transport.flush(true);
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(sendBeacon.mock.calls[0]?.[0]).toBe("https://api.test/api/v1/events");
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(transport.pending()).toBe(0);
  });

  it("falls back to fetch when sendBeacon refuses the payload", () => {
    const fetchImpl = fetchSpy();
    const sendBeacon = vi.fn((_url: string, _data: BodyInit) => false);
    const transport = createEventTransport({
      apiBase: "https://api.test",
      publicKey: "pk_demo",
      endUserId: "u_1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      sendBeacon,
      autoFlush: false,
    });
    transport.push(event("flow-1"));
    transport.flush(true);
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("requeues events when fetch rejects, bounded so offline pages do not grow forever", async () => {
    let rejectFetch: ((error: Error) => void) | undefined;
    const fetchImpl = vi.fn(
      () =>
        new Promise<Response>((_resolve, reject) => {
          rejectFetch = reject;
        }),
    );
    const transport = createEventTransport({
      apiBase: "https://api.test",
      publicKey: "pk_demo",
      endUserId: "u_1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      autoFlush: false,
      batchSize: 10,
    });
    transport.push(event("flow-1"));
    transport.flush();
    rejectFetch?.(new Error("offline"));
    await Promise.resolve();
    await Promise.resolve();
    expect(transport.pending()).toBe(1);
  });

  it("dispose flushes and ignores events pushed afterwards", () => {
    const fetchImpl = fetchSpy();
    const transport = createEventTransport({
      apiBase: "https://api.test",
      publicKey: "pk_demo",
      endUserId: "u_1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      sendBeacon: () => false,
      autoFlush: false,
    });
    transport.push(event("flow-1"));
    transport.dispose();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    transport.push(event("flow-2"));
    expect(transport.pending()).toBe(0);
  });

  it("uses an in-memory fallback store", () => {
    const store = createStore(null);
    store.set("k", "v");
    expect(store.get("k")).toBe("v");
    store.remove("k");
    expect(store.get("k")).toBeNull();
  });
});
