import type { LanguageModel } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const generateTextMock = vi.fn();

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    generateText: (...args: unknown[]) => generateTextMock(...args),
  };
});

const { AiGenerationError, generateObject } = await import("../src/ai");

const fakeModel = { modelId: "fake-model" } as unknown as LanguageModel;
const schema = z.object({ title: z.string() });

describe("generateObject", () => {
  beforeEach(() => {
    generateTextMock.mockReset();
  });

  it("calls AI SDK generateText with Output.object and returns { object }", async () => {
    generateTextMock.mockResolvedValue({ output: { title: "Hello" } });

    const result = await generateObject({
      model: fakeModel,
      schema,
      system: "system prompt",
      prompt: "user prompt",
    });

    expect(result).toEqual({ object: { title: "Hello" } });
    expect(generateTextMock).toHaveBeenCalledTimes(1);
    const call = generateTextMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(call.model).toBe(fakeModel);
    expect(call.system).toBe("system prompt");
    expect(call.prompt).toBe("user prompt");
    expect(call.temperature).toBe(0.3);
    expect(call.maxOutputTokens).toBe(1600);
    expect(call.maxRetries).toBe(1);
    expect(call.output).toBeDefined();
  });

  it("forwards explicit generation options", async () => {
    generateTextMock.mockResolvedValue({ output: { title: "Custom" } });

    await generateObject({
      model: fakeModel,
      schema,
      prompt: "p",
      temperature: 0.9,
      maxOutputTokens: 200,
      maxRetries: 0,
    });

    const call = generateTextMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(call.temperature).toBe(0.9);
    expect(call.maxOutputTokens).toBe(200);
    expect(call.maxRetries).toBe(0);
  });

  it("throws AiGenerationError when the provider returns no output", async () => {
    generateTextMock.mockResolvedValue({ output: undefined });
    await expect(generateObject({ model: fakeModel, schema, prompt: "p" })).rejects.toMatchObject({
      name: "AiGenerationError",
      code: "GENERATION_FAILED",
    });

    generateTextMock.mockResolvedValue({ output: null });
    await expect(generateObject({ model: fakeModel, schema, prompt: "p" })).rejects.toBeInstanceOf(
      AiGenerationError,
    );
  });
});
