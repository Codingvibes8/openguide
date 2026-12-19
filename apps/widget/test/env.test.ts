import { describe, expect, it } from "vitest";
import { parseTraits, readScriptConfig, resolveUserId } from "../src/env";
import { createStore, type StorageLike } from "../src/storage";

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe("parseTraits", () => {
  it("returns an empty object for missing or invalid input", () => {
    expect(parseTraits(null)).toEqual({});
    expect(parseTraits(undefined)).toEqual({});
    expect(parseTraits("not json")).toEqual({});
    expect(parseTraits("[1,2,3]")).toEqual({});
    expect(parseTraits("42")).toEqual({});
    expect(parseTraits("null")).toEqual({});
  });

  it("keeps primitive trait values and drops objects/arrays", () => {
    expect(
      parseTraits(
        JSON.stringify({
          plan: "pro",
          seats: 12,
          beta: true,
          empty: null,
          nested: { a: 1 },
          list: [1, 2],
        }),
      ),
    ).toEqual({ plan: "pro", seats: 12, beta: true, empty: null });
  });

  it("caps string length, key length, and key count", () => {
    const long = parseTraits(JSON.stringify({ note: "x".repeat(500), ["k".repeat(80)]: "value" }));
    expect(long.note).toBe("x".repeat(200));
    expect(Object.keys(long)).toEqual(["note"]);

    const many: Record<string, number> = {};
    for (let i = 0; i < 40; i += 1) many[`t${i}`] = i;
    expect(Object.keys(parseTraits(JSON.stringify(many)))).toHaveLength(24);
  });

  it("ignores non-finite numbers", () => {
    expect(parseTraits('{"a":1e999,"b":3}')).toEqual({ b: 3 });
  });
});

describe("resolveUserId", () => {
  it("honors a supplied visitor id and trims/truncates it", () => {
    const storage = memoryStorage();
    expect(resolveUserId("pk_demo", "  user-42  ", storage)).toBe("user-42");
    expect(resolveUserId("pk_demo", "y".repeat(300), storage)).toHaveLength(128);
    expect(storage.data.size).toBe(0);
  });

  it("persists a generated anonymous id per public key", () => {
    const storage = memoryStorage();
    const first = resolveUserId("pk_demo", undefined, storage);
    expect(first).toMatch(/^anon_/);
    expect(resolveUserId("pk_demo", undefined, storage)).toBe(first);
    expect(storage.data.get("og_uid_pk_demo")).toBe(first);
    expect(resolveUserId("pk_other", undefined, storage)).not.toBe(first);
  });
});

describe("readScriptConfig", () => {
  function script(attrs: Record<string, string>, src = ""): HTMLScriptElement {
    const element = document.createElement("script");
    for (const [key, value] of Object.entries(attrs)) element.dataset[key] = value;
    if (src) element.src = src;
    return element;
  }

  it("returns null without script or data-key", () => {
    expect(readScriptConfig(null, "https://site.test")).toBeNull();
    expect(readScriptConfig(script({}), "https://site.test")).toBeNull();
  });

  it("reads key, API base, traits, and visitor id", () => {
    const storage = memoryStorage();
    const config = readScriptConfig(
      script(
        { key: "pk_demo", "user-id": "u-1", traits: '{"plan":"pro"}' },
        "https://cdn.example.com/widget/og.js",
      ),
      "https://site.test",
      storage,
    );
    expect(config).toEqual({
      publicKey: "pk_demo",
      apiBase: "https://cdn.example.com",
      userId: "u-1",
      traits: { plan: "pro" },
    });
  });

  it("uses data-api when provided and falls back to page origin otherwise", () => {
    const fromApi = readScriptConfig(
      script({ key: "pk_demo", api: "https://api.example.com/v1" }, "https://cdn.example.com/og.js"),
      "https://site.test",
      memoryStorage(),
    );
    expect(fromApi?.apiBase).toBe("https://api.example.com");

    const selfHosted = readScriptConfig(
      script({ key: "pk_demo" }, "https://site.test/og.js"),
      "https://site.test",
      memoryStorage(),
    );
    expect(selfHosted?.apiBase).toBe("https://site.test");

    const invalidApi = readScriptConfig(
      script({ key: "pk_demo", api: "javascript:alert(1)" }, "https://cdn.example.com/og.js"),
      "https://site.test",
      memoryStorage(),
    );
    expect(invalidApi?.apiBase).toBe("https://site.test");
  });

  it("survives localStorage throwing (private mode / sandboxed iframe)", () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(createStore(broken).get("x")).toBeNull();
    createStore(broken).set("x", "1");
    expect(createStore(broken).get("x")).toBeNull();

    const config = readScriptConfig(script({ key: "pk_demo" }), "https://site.test", broken);
    expect(config?.userId).toMatch(/^anon_/);
  });
});
