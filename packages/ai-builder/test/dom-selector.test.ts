import { beforeEach, describe, expect, it } from "vitest";
import {
  attrValueForSelector,
  isSafeSelector,
  isSimpleIdent,
  isStableClassToken,
} from "../src/selector-safety";
import {
  describeElement,
  generateSelector,
  selectorIsUnique,
} from "../src/dom-selector";

describe("isSafeSelector", () => {
  it("accepts simple and compound selectors", () => {
    for (const selector of [
      "#app",
      "#create-project",
      ".btn-primary",
      'button[data-testid="create-project"]',
      "a[href='#section']",
      "main > section:nth-of-type(2)",
      "ul li:first-child",
      "div.card.primary + p",
      "form > input[type=email]",
      "body > main > button:nth-of-type(1)",
      "h2 ~ p",
      "h2 + p",
      "section > h2 + p:nth-of-type(1)",
    ]) {
      expect(isSafeSelector(selector), selector).toBe(true);
    }
  });

  it("rejects unsafe or unsupported selectors", () => {
    for (const selector of [
      "",
      "   ",
      "body",
      "html",
      "*",
      ":root",
      "button:has(.child)",
      "button::before",
      "div:not(.x)",
      "script",
      "#1bad",
      ".a b".repeat(200),
      'button[data-testid="x',
      "div >",
      "div +",
      "button[data-x=\"javascript:alert(1)\"] > :has(1)",
    ]) {
      expect(isSafeSelector(selector), selector).toBe(false);
    }
  });
});

describe("selector-safety helpers", () => {
  it("validates identifier and attribute shapes", () => {
    expect(isSimpleIdent("create-project")).toBe(true);
    expect(isSimpleIdent("create-project-123456")).toBe(false);
    expect(isSimpleIdent("1abc")).toBe(false);
    expect(attrValueForSelector("  hello world  ")).toBe("hello world");
    expect(attrValueForSelector('bad"quote')).toBeNull();
    expect(attrValueForSelector("x".repeat(200))).toBeNull();
    expect(isStableClassToken("btn-primary")).toBe(true);
    expect(isStableClassToken("flex")).toBe(false);
    expect(isStableClassToken("items-center")).toBe(false);
    expect(isStableClassToken("Button_root__a1b2c3")).toBe(false);
    expect(isStableClassToken("css-1x2y3z")).toBe(false);
    expect(isStableClassToken("sc-bdfBwQ")).toBe(false);
  });
});

describe("generateSelector", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("prefers a unique stable id", () => {
    document.body.innerHTML = `
      <main id="app">
        <button id="create-project" data-testid="create-project" class="btn btn-primary">New</button>
      </main>`;
    const button = document.querySelector("button")!;
    expect(generateSelector(button)).toBe("#create-project");
  });

  it("ignores dynamic or duplicated ids and falls back to test attributes", () => {
    document.body.innerHTML = `
      <div id="ember1234">
        <button id="dup" class="btn-primary">One</button>
        <button id="dup" data-testid="second-action">Two</button>
      </div>`;
    const first = document.querySelectorAll("button")[0]!;
    const second = document.querySelectorAll("button")[1]!;
    expect(generateSelector(first)).not.toContain("#dup");
    expect(generateSelector(second)).toBe('button[data-testid="second-action"]');
  });

  it("uses aria-label and input name anchors", () => {
    document.body.innerHTML = `
      <button aria-label="Close dialog">×</button>
      <form><input name="email" type="email" /><input name="email" type="email" /></form>`;
    expect(generateSelector(document.querySelector("button")!)).toBe(
      'button[aria-label="Close dialog"]',
    );
    const inputs = document.querySelectorAll("input");
    // Duplicate names are not unique, so the generator must use a structural path.
    const selector = generateSelector(inputs[1]!);
    expect(isSafeSelector(selector)).toBe(true);
    expect(selector).not.toBe('input[name="email"]');
    expect(document.querySelectorAll(selector).length).toBe(1);
  });

  it("uses a semantic class when it is unique and ignores utility classes", () => {
    document.body.innerHTML = `
      <main>
        <section class="pricing-card"><span>x</span></section>
        <section class="stats-card"><span class="text-lg font-bold">y</span></section>
      </main>`;
    const card = document.querySelector(".pricing-card")!;
    expect(generateSelector(card)).toBe("section.pricing-card");
    const plainSpan = document.querySelector(".stats-card span")!;
    const selector = generateSelector(plainSpan);
    expect(selector).not.toContain("text-lg");
    expect(selector).not.toContain("font-bold");
    expect(isSafeSelector(selector)).toBe(true);
    expect(document.querySelectorAll(selector).length).toBe(1);
  });

  it("builds a unique structural path for anonymous repeated elements", () => {
    document.body.innerHTML = `
      <main>
        <ul>
          <li><span>Alpha</span></li>
          <li><span>Beta</span></li>
          <li><span>Gamma</span></li>
        </ul>
      </main>`;
    const items = document.querySelectorAll("li");
    for (const item of Array.from(items)) {
      const selector = generateSelector(item);
      expect(isSafeSelector(selector)).toBe(true);
      expect(document.querySelectorAll(selector).length).toBe(1);
      expect(document.querySelector(selector)).toBe(item);
    }
    expect(generateSelector(items[1]!)).toContain("nth-of-type(2)");
  });

  it("anchors structural paths at the nearest stable ancestor", () => {
    document.body.innerHTML = `
      <main data-testid="shell">
        <section>
          <button>Plain</button>
          <button>Another</button>
        </section>
        <section><button>Third</button></section>
      </main>`;
    const buttons = document.querySelectorAll("button");
    const selector = generateSelector(buttons[1]!);
    expect(selector).toContain('main[data-testid="shell"]');
    expect(isSafeSelector(selector)).toBe(true);
    expect(document.querySelectorAll(selector).length).toBe(1);
    expect(document.querySelector(selector)).toBe(buttons[1]);
  });

  it("returns valid selectors for every matched target", () => {
    document.body.innerHTML = `
      <div id="root">
        <button class="btn-primary">Save</button>
        <a href="/docs">Docs</a>
      </div>`;
    for (const element of Array.from(document.querySelectorAll("button, a"))) {
      const selector = generateSelector(element);
      expect(isSafeSelector(selector), selector).toBe(true);
      expect(document.querySelector(selector)).toBe(element);
      expect(selectorIsUnique(selector, document)).toBe(true);
    }
  });

  it("selectorIsUnique and describeElement are consistent", () => {
    document.body.innerHTML = `
      <button aria-label="Invite teammate"><span>+</span></button>
      <button>Cancel</button>
      <p class="note">Export monthly report</p>`;
    expect(selectorIsUnique('button[aria-label="Invite teammate"]')).toBe(true);
    expect(selectorIsUnique("button")).toBe(false);
    expect(selectorIsUnique(":has(*)")).toBe(false);
    expect(describeElement(document.querySelector("button")!)).toBe("Invite teammate");
    expect(describeElement(document.querySelector("p")!)).toBe("Export monthly report");
  });
});
