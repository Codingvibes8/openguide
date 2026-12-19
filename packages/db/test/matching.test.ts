import { describe, expect, it } from "vitest";
import {
  globToRegExp,
  isOriginAllowed,
  matchUrlPattern,
  matchesFlowContext,
  matchesTargetingRules,
  resolveRequestOrigin,
} from "../src/matching";

describe("matchUrlPattern — globs", () => {
  it("treats empty and * as match-all", () => {
    expect(matchUrlPattern("", "https://example.com/anything")).toBe(true);
    expect(matchUrlPattern("*", "https://example.com/anything")).toBe(true);
  });

  it("matches path globs against pathname and query", () => {
    expect(matchUrlPattern("/demo*", "http://localhost:3000/demo")).toBe(true);
    expect(matchUrlPattern("/demo*", "http://localhost:3000/demo?tooltip=1")).toBe(true);
    expect(matchUrlPattern("/demo*", "http://localhost:3000/pricing")).toBe(false);
    expect(matchUrlPattern("/app/*/settings", "https://acme.test/app/42/settings")).toBe(true);
    expect(matchUrlPattern("/app/*/settings", "https://acme.test/app/42/billing")).toBe(false);
  });

  it("matches query globs like *tooltip=1*", () => {
    expect(matchUrlPattern("*tooltip=1*", "http://localhost:3000/demo?tooltip=1")).toBe(true);
    expect(matchUrlPattern("*banner=1*", "http://localhost:3000/demo?banner=1")).toBe(true);
    expect(matchUrlPattern("*banner=1*", "http://localhost:3000/demo")).toBe(false);
  });

  it("matches absolute URL globs when a scheme is present", () => {
    expect(matchUrlPattern("https://app.example.com/dashboard*", "https://app.example.com/dashboard/overview")).toBe(true);
    expect(matchUrlPattern("https://app.example.com/dashboard*", "https://evil.example.com/dashboard")).toBe(false);
  });

  it("supports ? as a single-character wildcard and escapes regex metacharacters", () => {
    expect(globToRegExp("/v?/users").test("/v2/users")).toBe(true);
    expect(globToRegExp("/v?/users").test("/v10/users")).toBe(false);
    expect(matchUrlPattern("/pricing(pro)*", "https://x.test/pricing(pro)/checkout")).toBe(true);
    expect(matchUrlPattern("/pricing(pro)*", "https://x.test/pricingpro/checkout")).toBe(false);
  });
});

describe("matchUrlPattern — regex forms", () => {
  it("supports regex: prefix against the full URL or path+query", () => {
    expect(matchUrlPattern("regex:^/demo\\?banner=1", "http://localhost:3000/demo?banner=1")).toBe(true);
    expect(matchUrlPattern("regex:/settings$", "https://acme.test/app/settings")).toBe(true);
    expect(matchUrlPattern("regex:/settings$", "https://acme.test/app/settings/profile")).toBe(false);
  });

  it("supports /pattern/flags literal syntax", () => {
    expect(matchUrlPattern("/^https:\\/\\/app\\.example\\.com\\/dashboard/i", "https://APP.example.com/dashboard")).toBe(true);
    expect(matchUrlPattern("/^https:\\/\\/app\\.example\\.com\\/dashboard/i", "https://other.example.com/dashboard")).toBe(false);
  });

  it("returns false for invalid regexes instead of throwing", () => {
    expect(matchUrlPattern("regex:[unterminated", "https://example.com/")).toBe(false);
    expect(matchUrlPattern("/[/", "https://example.com/")).toBe(false);
  });

  it("returns false for non-http(s) URLs and garbage", () => {
    expect(matchUrlPattern("/demo*", "javascript:alert(1)")).toBe(false);
    expect(matchUrlPattern("/demo*", "data:text/html,hi")).toBe(false);
    expect(matchUrlPattern("/demo*", "%%%")).toBe(false);
  });
});

describe("isOriginAllowed", () => {
  const origins = ["http://localhost:3000", "https://app.example.com", "https://*.example.com"];

  it("allows exact origins including ports", () => {
    expect(isOriginAllowed("http://localhost:3000", origins)).toBe(true);
    expect(isOriginAllowed("http://localhost:3001", origins)).toBe(false);
    expect(isOriginAllowed("https://app.example.com", origins)).toBe(true);
    expect(isOriginAllowed("http://app.example.com", origins)).toBe(false);
    expect(isOriginAllowed("https://app.example.com:8443", origins)).toBe(false);
  });

  it("allows wildcard subdomains but not the apex or lookalikes", () => {
    expect(isOriginAllowed("https://docs.example.com", origins)).toBe(true);
    expect(isOriginAllowed("https://a.b.example.com", origins)).toBe(true);
    expect(isOriginAllowed("https://example.com", origins)).toBe(false);
    expect(isOriginAllowed("https://evil-example.com", origins)).toBe(false);
    expect(isOriginAllowed("https://example.com.evil.test", origins)).toBe(false);
  });

  it("supports * only for valid http(s) origins", () => {
    expect(isOriginAllowed("https://anything.test", ["*"])).toBe(true);
    expect(isOriginAllowed("null", ["*"])).toBe(false);
    expect(isOriginAllowed("file://", ["*"])).toBe(false);
    expect(isOriginAllowed("not a url", origins)).toBe(false);
  });

  it("ignores malformed allowlist entries", () => {
    expect(isOriginAllowed("https://good.test", ["", "not-a-url", "https://good.test"])).toBe(true);
    expect(isOriginAllowed("https://good.test", ["", "not-a-url"])).toBe(false);
  });
});

describe("resolveRequestOrigin", () => {
  it("prefers the request Origin header", () => {
    expect(resolveRequestOrigin("https://shop.test", "https://other.test/page")).toBe("https://shop.test");
  });
  it("falls back to the page URL when no usable Origin header was sent", () => {
    expect(resolveRequestOrigin(null, "https://shop.test/page")).toBe("https://shop.test");
    expect(resolveRequestOrigin("null", "https://shop.test/page")).toBe("https://shop.test");
    expect(resolveRequestOrigin(undefined, undefined)).toBeNull();
    expect(resolveRequestOrigin("https://shop.test", "not a url")).toBe("https://shop.test");
  });
});

describe("matchesTargetingRules", () => {
  it("matches when no rules are present", () => {
    expect(matchesTargetingRules({}, {})).toBe(true);
    expect(matchesTargetingRules(null, { role: "admin" })).toBe(true);
    expect(matchesTargetingRules({ all: [], any: [], none: [] }, {})).toBe(true);
  });

  it("evaluates every operator", () => {
    const traits = { plan: "Pro", seats: 12, email: "ada@example.com", active: true };
    expect(matchesTargetingRules({ all: [{ attribute: "plan", operator: "equals", value: "pro" }] }, traits)).toBe(true);
    expect(matchesTargetingRules({ all: [{ attribute: "plan", operator: "not_equals", value: "free" }] }, traits)).toBe(true);
    expect(matchesTargetingRules({ all: [{ attribute: "email", operator: "contains", value: "example" }] }, traits)).toBe(true);
    expect(matchesTargetingRules({ all: [{ attribute: "seats", operator: "exists" }] }, traits)).toBe(true);
    expect(matchesTargetingRules({ all: [{ attribute: "missing", operator: "exists" }] }, traits)).toBe(false);
    expect(matchesTargetingRules({ all: [{ attribute: "plan", operator: "in", value: ["free", "pro"] }] }, traits)).toBe(true);
    expect(matchesTargetingRules({ all: [{ attribute: "plan", operator: "in", value: ["enterprise"] }] }, traits)).toBe(false);
    expect(matchesTargetingRules({ all: [{ attribute: "plan", operator: "in", value: "pro" }] }, traits)).toBe(false);
  });

  it("combines all, any, and none groups", () => {
    const rules = {
      all: [{ attribute: "plan", operator: "equals" as const, value: "pro" }],
      any: [
        { attribute: "role", operator: "equals" as const, value: "admin" },
        { attribute: "beta", operator: "equals" as const, value: "true" },
      ],
      none: [{ attribute: "role", operator: "equals" as const, value: "guest" }],
    };
    expect(matchesTargetingRules(rules, { plan: "pro", role: "admin" })).toBe(true);
    expect(matchesTargetingRules(rules, { plan: "pro", role: "guest", beta: true })).toBe(false);
    expect(matchesTargetingRules(rules, { plan: "free", role: "admin" })).toBe(false);
    expect(matchesTargetingRules(rules, { plan: "pro", role: "member" })).toBe(false);
  });

  it("treats a missing trait as not equal to a concrete value", () => {
    expect(matchesTargetingRules({ all: [{ attribute: "plan", operator: "not_equals", value: "free" }] }, {})).toBe(true);
    expect(matchesTargetingRules({ all: [{ attribute: "plan", operator: "equals", value: "free" }] }, {})).toBe(false);
  });
});

describe("matchesFlowContext", () => {
  const flow = {
    urlPattern: "/demo*",
    targetingRules: { all: [{ attribute: "plan", operator: "equals" as const, value: "pro" }] },
  };
  it("requires both URL and targeting matches", () => {
    expect(matchesFlowContext(flow, { url: "http://localhost:3000/demo?banner=1", traits: { plan: "pro" } })).toBe(true);
    expect(matchesFlowContext(flow, { url: "http://localhost:3000/demo", traits: { plan: "free" } })).toBe(false);
    expect(matchesFlowContext(flow, { url: "http://localhost:3000/pricing", traits: { plan: "pro" } })).toBe(false);
  });
});
