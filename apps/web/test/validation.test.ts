import { describe, expect, it } from "vitest";
import {
  allowedOriginsSchema,
  checkoutSchema,
  createFlowSchema,
  generateAiSchema,
  replaceStepsSchema,
  stepFieldsSchema,
  themeInputSchema,
  updateWorkspaceKeysSchema,
  widgetConfigQuerySchema,
} from "@/lib/validation";
import { eventBatchSchema } from "@/lib/ingestion";

function firstIssueMessage(result: { success: boolean; error?: { issues: { message: string }[] } }): string {
  return result.error?.issues[0]?.message ?? "";
}

describe("theme and origin validation", () => {
  it("accepts a valid partial theme and rejects malformed values", () => {
    const parsed = themeInputSchema.parse({ primaryColor: "#10B981", borderRadius: 12 });
    expect(parsed.primaryColor).toBe("#10B981");
    expect(themeInputSchema.safeParse({ primaryColor: "green" }).success).toBe(false);
    expect(themeInputSchema.safeParse({ borderRadius: 40 }).success).toBe(false);
    expect(themeInputSchema.safeParse({ fontFamily: "comic-sans" }).success).toBe(false);
  });

  it("normalizes, dedupes, and validates allowed origins", () => {
    const origins = allowedOriginsSchema.parse([
      "HTTPS://App.Example.com/",
      "https://app.example.com",
      "https://*.preview.example.com",
      "*",
    ]);
    expect(origins).toEqual([
      "https://app.example.com",
      "https://*.preview.example.com",
      "*",
    ]);
  });

  it("rejects origins with paths, credentials, or invalid wildcards", () => {
    expect(allowedOriginsSchema.safeParse(["https://app.example.com/admin"]).success).toBe(false);
    expect(allowedOriginsSchema.safeParse(["https://user:pass@app.example.com"]).success).toBe(false);
    expect(allowedOriginsSchema.safeParse(["https://foo.*.example.com"]).success).toBe(false);
    expect(allowedOriginsSchema.safeParse(["javascript:alert(1)"]).success).toBe(false);
  });
});

describe("flow and step schemas", () => {
  it("applies defaults when creating flows", () => {
    const input = createFlowSchema.parse({
      projectId: "00000000-0000-4000-8100-000000000001",
      name: "Welcome tour",
      type: "tour",
    });
    expect(input.urlPattern).toBe("*");
    expect(input.status).toBe("draft");
    expect(input.targetingRules).toEqual({});
  });

  it("accepts safe selectors and rejects unsafe or injected ones", () => {
    const base = {
      title: "Create project",
      bodyMarkdown: "",
      placement: "bottom" as const,
      triggerNext: "next_btn" as const,
    };
    const safe = [
      "#traffic-chart",
      '[data-testid="create-project"]',
      "button.primary",
      "a[href='/docs']",
      "div#app > main > section:nth-of-type(2) button",
      "form[name=signup] input[type='email']",
    ];
    for (const selector of safe) {
      expect(stepFieldsSchema.safeParse({ ...base, cssSelector: selector }).success, selector).toBe(true);
    }
    const unsafe = [
      "",
      "*",
      "body",
      ":root",
      "script",
      "button:has(.icon)",
      "div::before",
      "div:not(.hidden)",
      "input[onclick='steal()']",
      "a[href^='javascript:']",
      "a[href='javascript:alert(1)']",
      "div".repeat(300),
    ];
    for (const selector of unsafe) {
      expect(stepFieldsSchema.safeParse({ ...base, cssSelector: selector }).success, selector).toBe(false);
    }
  });

  it("validates bulk step replacement while keeping optional ids", () => {
    const parsed = replaceStepsSchema.parse({
      steps: [
        {
          id: "00000000-0000-4000-8300-000000000001",
          cssSelector: "#traffic-chart",
          title: "Traffic",
          bodyMarkdown: "**Live** traffic",
          placement: "right",
          triggerNext: "click",
        },
        {
          cssSelector: '[data-testid="create-project"]',
          title: "Create",
          bodyMarkdown: "",
        },
      ],
    });
    expect(parsed.steps).toHaveLength(2);
    expect(parsed.steps[1]?.placement).toBe("bottom");
    expect(parsed.steps[1]?.triggerNext).toBe("next_btn");
    expect(replaceStepsSchema.safeParse({ steps: [{ cssSelector: ":has(x)" }] }).success).toBe(false);
  });
});

describe("AI request and BYOK key schemas", () => {
  it("validates AI generation requests and defaults apply to true", () => {
    const parsed = generateAiSchema.parse({ snapshotHtml: "<main><button>Go</button></main>" });
    expect(parsed.apply).toBe(true);
    expect(generateAiSchema.safeParse({ snapshotHtml: "" }).success).toBe(false);
    expect(generateAiSchema.safeParse({ snapshotHtml: "<p>x</p>", provider: "mistral" }).success).toBe(false);
    expect(generateAiSchema.safeParse({ snapshotHtml: "<p>x</p>", maxSteps: 20 }).success).toBe(false);
  });

  it("accepts write-only key updates, clears, and unsets", () => {
    const parsed = updateWorkspaceKeysSchema.parse({
      keys: { openai: "sk-test-12345678", anthropic: "" },
      clear: ["google"],
      defaultProvider: null,
    });
    expect(parsed.keys?.openai).toBe("sk-test-12345678");
    expect(parsed.defaultProvider).toBeNull();
    expect(updateWorkspaceKeysSchema.safeParse({ keys: { openai: "short" } }).success).toBe(false);
    expect(updateWorkspaceKeysSchema.safeParse({ keys: { openai: "has spaces in it" } }).success).toBe(false);
    expect(updateWorkspaceKeysSchema.safeParse({ clear: ["unknown"] }).success).toBe(false);
  });
});

describe("public API schemas", () => {
  it("requires key and url for widget config", () => {
    expect(widgetConfigQuerySchema.safeParse({ key: "pk_demo", url: "https://app.example.com/" }).success).toBe(true);
    expect(widgetConfigQuerySchema.safeParse({ key: "pk_demo" }).success).toBe(false);
    expect(widgetConfigQuerySchema.safeParse({ url: "https://app.example.com/" }).success).toBe(false);
  });

  it("validates event batches and enforces the 100 event cap", () => {
    const valid = {
      key: "pk_demo_openguide",
      endUserId: "user-1",
      events: [{ flowId: "00000000-0000-4000-8200-000000000001", stepId: null, eventType: "dismissed" }],
    };
    expect(eventBatchSchema.safeParse(valid).success).toBe(true);
    expect(eventBatchSchema.safeParse({ ...valid, events: [] }).success).toBe(false);
    expect(eventBatchSchema.safeParse({ ...valid, events: [{ ...valid.events[0], eventType: "clicked" }] }).success).toBe(false);
    const tooMany = Array.from({ length: 101 }, () => valid.events[0]);
    expect(eventBatchSchema.safeParse({ ...valid, events: tooMany }).success).toBe(false);
    const atCap = Array.from({ length: 100 }, () => valid.events[0]);
    expect(eventBatchSchema.safeParse({ ...valid, events: atCap }).success).toBe(true);
  });

  it("limits checkout to paid plans", () => {
    const workspaceId = "00000000-0000-4000-8000-000000000001";
    expect(checkoutSchema.safeParse({ workspaceId, plan: "pro" }).success).toBe(true);
    expect(checkoutSchema.safeParse({ workspaceId, plan: "free" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ workspaceId: "nope", plan: "pro" }).success).toBe(false);
  });

  it("reports a helpful first issue message", () => {
    const result = createFlowSchema.safeParse({ projectId: "bad", name: "", type: "tour" });
    expect(result.success).toBe(false);
    if (!result.success) expect(firstIssueMessage(result).length).toBeGreaterThan(0);
  });
});
