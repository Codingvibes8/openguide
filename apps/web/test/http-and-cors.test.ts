import { describe, expect, it } from "vitest";
import { verifyAdminCredentials } from "@/lib/admin-auth";
import { corsHeaders, evaluatePublicOrigin, normalizeOrigin } from "@/lib/cors";
import { ApiError } from "@/lib/errors";
import { apiErrorResponse, parseUuidParam, parseWithSchema, readJsonBody } from "@/lib/http";
import { createRateLimiter } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { normalizeOriginPattern, sanitizeProjectTheme } from "@/lib/theme";
import { parseTraitsParam } from "@/lib/widget-config";
import { z } from "zod";

describe("rate limiter", () => {
  it("allowlists up to the limit, then blocks with a retry delay", () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000 });
    const t0 = 1_000_000;
    expect(limiter.check("1.2.3.4", t0)).toMatchObject({ allowed: true, remaining: 1, retryAfterSeconds: 0 });
    expect(limiter.check("1.2.3.4", t0 + 10)).toMatchObject({ allowed: true, remaining: 0 });
    const blocked = limiter.check("1.2.3.4", t0 + 20);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    // Independent buckets
    expect(limiter.check("5.6.7.8", t0 + 20).allowed).toBe(true);
    // Window reset
    expect(limiter.check("1.2.3.4", t0 + 60_001).allowed).toBe(true);
  });

  it("bounds memory by evicting when many keys appear", () => {
    const limiter = createRateLimiter({ limit: 5, windowMs: 60_000, maxKeys: 100 });
    for (let i = 0; i < 150; i += 1) {
      expect(limiter.check(`key-${i}`, 1_000 + i).allowed).toBe(true);
    }
    // Still functional after eviction
    expect(limiter.check("fresh-key", 2_000).allowed).toBe(true);
  });
});

describe("CORS helpers", () => {
  const allowed = ["https://app.example.com", "https://*.preview.example.com"];

  it("normalizes origins and rejects non-http schemes", () => {
    expect(normalizeOrigin("https://App.Example.com/some/path?x=1")).toBe("https://app.example.com");
    expect(normalizeOrigin("null")).toBeNull();
    expect(normalizeOrigin("javascript:alert(1)")).toBeNull();
    expect(normalizeOrigin(undefined)).toBeNull();
  });

  it("allows exact and wildcard origins and denies others", () => {
    expect(evaluatePublicOrigin("https://app.example.com", "https://app.example.com/demo", allowed)).toEqual({
      origin: "https://app.example.com",
      allowed: true,
    });
    expect(evaluatePublicOrigin("https://branch.preview.example.com", null, allowed)).toEqual({
      origin: "https://branch.preview.example.com",
      allowed: true,
    });
    expect(evaluatePublicOrigin("https://evil.example.net", "https://app.example.com/demo", allowed).allowed).toBe(false);
    // Falls back to page URL when Origin is absent
    expect(evaluatePublicOrigin(null, "https://app.example.com/demo?x=1", allowed)).toEqual({
      origin: "https://app.example.com",
      allowed: true,
    });
    expect(evaluatePublicOrigin(null, null, allowed)).toEqual({ origin: null, allowed: false });
  });

  it("reflects only validated origins in CORS headers", () => {
    const ok = corsHeaders("https://app.example.com", { methods: "GET,OPTIONS" });
    expect(ok["Access-Control-Allow-Origin"]).toBe("https://app.example.com");
    expect(ok["Access-Control-Allow-Methods"]).toBe("GET,OPTIONS");
    expect(ok.Vary).toBe("Origin");
    expect(corsHeaders(null)).toEqual({ Vary: "Origin" });
  });
});

describe("request helpers", () => {
  it("extracts a bounded client IP", () => {
    const forwarded = new Request("http://localhost/", { headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" } });
    expect(getClientIp(forwarded)).toBe("203.0.113.7");
    const real = new Request("http://localhost/", { headers: { "x-real-ip": "198.51.100.2" } });
    expect(getClientIp(real)).toBe("198.51.100.2");
    const weird = new Request("http://localhost/", { headers: { "x-forwarded-for": "<script>" } });
    expect(getClientIp(weird)).toBe("local");
  });

  it("reads JSON bodies with size and validity limits", async () => {
    const ok = new Request("http://localhost/", { method: "POST", body: '{"a":1}' });
    await expect(readJsonBody(ok)).resolves.toEqual({ a: 1 });

    const empty = new Request("http://localhost/", { method: "POST", body: "  " });
    await expect(readJsonBody(empty)).rejects.toMatchObject({ status: 400, code: "INVALID_JSON" });

    const bad = new Request("http://localhost/", { method: "POST", body: "{oops" });
    await expect(readJsonBody(bad)).rejects.toMatchObject({ status: 400, code: "INVALID_JSON" });

    const big = new Request("http://localhost/", { method: "POST", body: JSON.stringify({ v: "x".repeat(2048) }) });
    await expect(readJsonBody(big, 512)).rejects.toMatchObject({ status: 413, code: "PAYLOAD_TOO_LARGE" });
  });

  it("validates UUID params and Zod input with ApiError", () => {
    expect(parseUuidParam("00000000-0000-4000-8100-000000000001", "project id")).toBe(
      "00000000-0000-4000-8100-000000000001",
    );
    expect(() => parseUuidParam("not-a-uuid")).toThrowError(ApiError);
    expect(() => parseWithSchema(z.object({ n: z.number() }), { n: "x" })).toThrowError(ApiError);
  });

  it("formats ApiError and unexpected errors as safe JSON responses", async () => {
    const known = apiErrorResponse(new ApiError(409, "CONFLICT", "Already exists."));
    expect(known.status).toBe(409);
    await expect(known.json()).resolves.toMatchObject({ error: { code: "CONFLICT", message: "Already exists." } });

    const unknown = apiErrorResponse(new Error("connection string postgres://secret"));
    expect(unknown.status).toBe(500);
    const body = (await unknown.json()) as { error: { message: string } };
    expect(body.error.message).toBe("Something went wrong on the server.");
    expect(JSON.stringify(body)).not.toContain("secret");
  });

  it("verifies admin credentials in constant time", () => {
    const expected = { email: "admin@openguide.local", password: "openguide-demo" };
    expect(verifyAdminCredentials("admin@openguide.local", "openguide-demo", expected)).toBe(true);
    expect(verifyAdminCredentials("  ADMIN@OpenGuide.local ", "openguide-demo", expected)).toBe(true);
    expect(verifyAdminCredentials("admin@openguide.local", "wrong", expected)).toBe(false);
    expect(verifyAdminCredentials("other@openguide.local", "openguide-demo", expected)).toBe(false);
  });
});

describe("theme and traits helpers", () => {
  it("sanitizes project themes with safe defaults", () => {
    const theme = sanitizeProjectTheme({
      primaryColor: "#10B981",
      accentColor: "red",
      borderRadius: 99,
      fontFamily: "geist",
      extra: "ignored",
    });
    expect(theme.primaryColor).toBe("#10b981");
    expect(theme.backgroundColor).toBe("#0c0f14");
    expect(theme.borderRadius).toBe(32);
    expect(theme.fontFamily).toBe("geist");
    expect(sanitizeProjectTheme(null).primaryColor).toBe("#10b981");
  });

  it("normalizes origin patterns", () => {
    expect(normalizeOriginPattern("HTTPS://App.Example.com/")).toBe("https://app.example.com");
    expect(normalizeOriginPattern("https://*.example.com")).toBe("https://*.example.com");
    expect(normalizeOriginPattern("*")).toBe("*");
    expect(normalizeOriginPattern("https://app.example.com/login")).toBeNull();
    expect(normalizeOriginPattern("ftp://example.com")).toBeNull();
  });

  it("parses widget traits defensively", () => {
    expect(parseTraitsParam('{"plan":"pro","seats":12,"admin":true,"empty":null}')).toEqual({
      plan: "pro",
      seats: 12,
      admin: true,
      empty: null,
    });
    expect(parseTraitsParam("not-json")).toEqual({});
    expect(parseTraitsParam("[1,2]")).toEqual({});
    expect(parseTraitsParam('{"nested":{"a":1},"arr":[1]}')).toEqual({});
    const huge = parseTraitsParam(JSON.stringify({ plan: "x".repeat(500) }));
    expect(String(huge.plan).length).toBe(200);
  });
});
