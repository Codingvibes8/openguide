import { parse, NodeType, type HTMLElement as ParsedElement, type Node } from "node-html-parser";
import {
  buildSelectorCandidates,
  describeElement,
  INTERACTIVE_ROLES,
  INTERACTIVE_TAGS,
} from "./selector-heuristics";
import {
  attrValueForSelector,
  isSafeSelector,
  TEST_ATTRIBUTES,
} from "./selector-safety";

export interface SelectorCandidate {
  /** Primary selector, verified to be safe. */
  selector: string;
  tag: string;
  label: string;
  interactive: boolean;
}

export interface SanitizeStats {
  inputBytes: number;
  outputBytes: number;
  elements: number;
  removedElements: number;
  redactions: number;
  truncated: boolean;
}

export interface SanitizedSnapshot {
  html: string;
  selectors: SelectorCandidate[];
  stats: SanitizeStats;
}

export interface SanitizeOptions {
  /** Maximum number of elements kept in the serialized snapshot. */
  maxElements?: number;
  /** Maximum characters of sanitized HTML. */
  maxChars?: number;
  /** Maximum number of selector candidates returned. */
  maxSelectors?: number;
}

const DEFAULT_MAX_ELEMENTS = 400;
const DEFAULT_MAX_CHARS = 24_000;
const DEFAULT_MAX_SELECTORS = 100;

const DROP_TAGS = new Set([
  "script",
  "style",
  "noscript",
  "template",
  "svg",
  "canvas",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "link",
  "meta",
  "base",
  "head",
  "title",
  "video",
  "audio",
  "source",
  "track",
  "map",
  "area",
  "math",
  "param",
  "marquee",
  "portal",
]);

const ALLOWED_TAGS = new Set([
  "html",
  "body",
  "main",
  "header",
  "footer",
  "nav",
  "section",
  "article",
  "aside",
  "div",
  "span",
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "dl",
  "dt",
  "dd",
  "a",
  "button",
  "label",
  "form",
  "fieldset",
  "legend",
  "input",
  "select",
  "option",
  "optgroup",
  "textarea",
  "output",
  "datalist",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "caption",
  "colgroup",
  "col",
  "img",
  "figure",
  "figcaption",
  "strong",
  "em",
  "b",
  "i",
  "u",
  "s",
  "small",
  "mark",
  "code",
  "pre",
  "kbd",
  "samp",
  "blockquote",
  "q",
  "cite",
  "abbr",
  "time",
  "hr",
  "br",
  "details",
  "summary",
  "dialog",
  "progress",
  "meter",
  "address",
  "search",
  "menu",
]);

const VOID_TAGS = new Set(["area", "br", "col", "hr", "img", "input", "wbr"]);

const HIDDEN_CLASSES = new Set(["hidden", "sr-only", "invisible", "d-none", "is-hidden", "display-none"]);

const ALLOWED_ARIA_STATES = new Set([
  "aria-expanded",
  "aria-pressed",
  "aria-selected",
  "aria-checked",
  "aria-current",
  "aria-haspopup",
  "aria-disabled",
  "aria-required",
  "aria-invalid",
  "aria-busy",
  "aria-controls",
  "aria-autocomplete",
]);

const BOOLEAN_ATTRS = new Set(["disabled", "readonly", "required", "multiple", "checked", "selected", "open"]);

const ALLOWED_INPUT_TYPES = new Set([
  "button",
  "submit",
  "reset",
  "text",
  "email",
  "password",
  "search",
  "tel",
  "url",
  "number",
  "checkbox",
  "radio",
  "range",
  "date",
  "time",
  "month",
  "week",
  "datetime-local",
  "file",
  "color",
]);

const ALLOWED_BUTTON_TYPES = new Set(["button", "submit", "reset"]);

const ATTR_ORDER = [
  "id",
  "class",
  "role",
  "data-testid",
  "data-test-id",
  "data-cy",
  "data-qa",
  "data-test",
  "aria-label",
  ...Array.from(ALLOWED_ARIA_STATES),
  "name",
  "type",
  "href",
  "for",
  "placeholder",
  "title",
  "alt",
  "value",
  "scope",
  "colspan",
  "rowspan",
  ...Array.from(BOOLEAN_ATTRS),
];

export interface RedactionResult {
  text: string;
  count: number;
}

/**
 * Redact common PII and secret shapes from snapshot text and attribute values.
 * Order matters: token formats first, then contact/payment data, then bare
 * long numeric identifiers.
 */
export function redactSensitiveText(input: string): RedactionResult {
  if (!input) return { text: "", count: 0 };
  let text = input;
  let count = 0;

  const apply = (pattern: RegExp, replacement: string): void => {
    text = text.replace(pattern, () => {
      count += 1;
      return replacement;
    });
  };

  // Bearer tokens and JWTs.
  apply(/\bBearer\s+[A-Za-z0-9._~+/-]{12,}=*/gi, "Bearer [token]");
  apply(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\b/g, "[token]");
  // Common provider key formats.
  apply(
    /\b(?:sk-(?:ant-|proj-)?[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|pk_(?:live|test)_[A-Za-z0-9]{10,})\b/g,
    "[token]",
  );
  // Email addresses.
  apply(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]");
  // US Social Security numbers.
  apply(/\b\d{3}-\d{2}-\d{4}\b/g, "[ssn]");
  // Payment card numbers (13–19 digits, optionally grouped).
  text = text.replace(/\b(?:\d[ -]?){13,19}\b/g, (match) => {
    const digits = match.replace(/\D/g, "");
    if (digits.length < 13 || digits.length > 19) return match;
    count += 1;
    return "[card]";
  });
  // Phone numbers (10–15 digits with common separators).
  text = text.replace(/\+?\d[\d\s().-]{7,}\d/g, (match) => {
    const digits = match.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) return match;
    count += 1;
    return "[phone]";
  });
  // Long standalone numeric identifiers (order numbers, account IDs, etc.).
  apply(/\b\d{6,}\b/g, "[number]");

  return { text, count };
}

function isElement(node: Node): node is ParsedElement {
  return node.nodeType === NodeType.ELEMENT_NODE;
}

function lowerAttributes(el: ParsedElement): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(el.attributes)) {
    result[key.toLowerCase()] = value;
  }
  return result;
}

function tagOf(el: ParsedElement): string {
  return (el.rawTagName ?? "").toLowerCase();
}

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function sanitizeId(raw: string): string | null {
  const value = raw.trim();
  if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(value)) return null;
  // Skip ids that look auto-generated / unstable.
  if (/\d{4,}/.test(value)) return null;
  if (/^(?:ember|react|radix|headlessui|mui|yui|j_id|__next|:r)/i.test(value)) return null;
  return value;
}

function sanitizeClassList(raw: string): string {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const token of raw.split(/\s+/)) {
    if (kept.length >= 8) break;
    if (!/^[A-Za-z_][A-Za-z0-9_-]{0,39}$/.test(token)) continue;
    if (seen.has(token)) continue;
    seen.add(token);
    kept.push(token);
  }
  return kept.join(" ");
}

function safeHref(raw: string): string | null {
  const value = raw.trim();
  if (!value || value.length > 240) return null;
  const lower = value.toLowerCase();
  const allowed =
    value.startsWith("#") ||
    (value.startsWith("/") && !value.startsWith("//")) ||
    lower.startsWith("https://") ||
    lower.startsWith("http://");
  if (!allowed) return null;
  if (/[\s"'<>`\\]/.test(value)) return null;
  return redactSensitiveText(value).text.slice(0, 200);
}

function truncate(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

/**
 * Sanitize an untrusted HTML snapshot before it reaches a language model.
 *
 * - drops scripts, styles, embeds, svg/css, hidden nodes, comments, and head
 * - keeps semantic/layout tags and only selector-friendly attributes
 * - removes event handlers, inline styles, media sources, and hidden inputs
 * - redacts emails, phones, card/SSN numbers, long digits, and tokens
 * - bounds output by element and character budgets
 * - collects safe selector candidates for prompt grounding and AI fallbacks
 */
export function sanitizeSnapshot(rawHtml: string, options: SanitizeOptions = {}): SanitizedSnapshot {
  const maxElements = options.maxElements ?? DEFAULT_MAX_ELEMENTS;
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  const maxSelectors = options.maxSelectors ?? DEFAULT_MAX_SELECTORS;

  const input = typeof rawHtml === "string" ? rawHtml : "";
  const removed = { count: 0 };

  let root: ParsedElement;
  try {
    root = parse(input, { comment: false });
  } catch {
    root = parse("", { comment: false });
  }

  // ── Pass 1: clean the tree in place ───────────────────────────────────────
  const cleanAttributes = (el: ParsedElement, tag: string, rawAttrs: Record<string, string>, stats: { redactions: number }): void => {
    const out: Record<string, string> = {};
    const redact = (value: string, max: number): string => {
      const result = redactSensitiveText(collapseWhitespace(value));
      stats.redactions += result.count;
      return truncate(result.text, max);
    };

    for (const [name, rawValue] of Object.entries(rawAttrs)) {
      if (BOOLEAN_ATTRS.has(name)) {
        out[name] = "";
        continue;
      }
      if (TEST_ATTRIBUTES.includes(name as (typeof TEST_ATTRIBUTES)[number])) {
        const value = attrValueForSelector(rawValue);
        if (value) out[name] = value;
        continue;
      }
      if (ALLOWED_ARIA_STATES.has(name)) {
        const value = rawValue.trim().toLowerCase();
        if (/^[a-z]{1,20}$/.test(value)) out[name] = value;
        continue;
      }
      switch (name) {
        case "id": {
          const id = sanitizeId(rawValue);
          if (id) out.id = id;
          break;
        }
        case "class": {
          const classes = sanitizeClassList(rawValue);
          if (classes) out.class = classes;
          break;
        }
        case "role": {
          const role = rawValue.trim().toLowerCase();
          if (/^[a-z][a-z-]{0,30}$/.test(role)) out.role = role;
          break;
        }
        case "aria-label":
        case "title":
        case "alt":
        case "placeholder": {
          const value = redact(rawValue, name === "aria-label" ? 100 : 120);
          if (value) out[name] = value;
          break;
        }
        case "name": {
          const value = redact(rawValue, 64);
          if (/^[A-Za-z0-9_.:-]{1,64}$/.test(value)) out.name = value;
          break;
        }
        case "type": {
          const value = rawValue.trim().toLowerCase();
          const allowed = tag === "button" ? ALLOWED_BUTTON_TYPES : tag === "input" ? ALLOWED_INPUT_TYPES : null;
          if (allowed?.has(value)) out.type = value;
          break;
        }
        case "href": {
          if (tag === "a" || tag === "area") {
            const href = safeHref(rawValue);
            if (href) out.href = href;
          }
          break;
        }
        case "for":
        case "list": {
          const value = rawValue.trim();
          if (/^[A-Za-z][A-Za-z0-9_:-]{0,63}$/.test(value)) out[name] = value;
          break;
        }
        case "value": {
          const inputType = (rawAttrs.type ?? "").trim().toLowerCase();
          const isButtonValue = tag === "input" && (inputType === "submit" || inputType === "button" || inputType === "reset");
          if (isButtonValue) {
            const value = redact(rawValue, 80);
            if (value) out.value = value;
          }
          break;
        }
        case "scope": {
          const value = rawValue.trim().toLowerCase();
          if (["row", "col", "rowgroup", "colgroup"].includes(value)) out.scope = value;
          break;
        }
        case "colspan":
        case "rowspan": {
          const value = rawValue.trim();
          if (/^\d{1,2}$/.test(value)) out[name] = value;
          break;
        }
        default:
          // Drop everything else: style, on*, src, action, target, data-*, etc.
          break;
      }
    }

    for (const key of Object.keys(el.attributes)) el.removeAttribute(key);
    for (const [key, value] of Object.entries(out)) el.setAttribute(key, value);
  };

  const isHiddenElement = (el: ParsedElement, tag: string, attrs: Record<string, string>): boolean => {
    if ("hidden" in attrs) return true;
    if (attrs["aria-hidden"] === "true") return true;
    if (tag === "input" && (attrs.type ?? "").trim().toLowerCase() === "hidden") return true;
    if (tag === "dialog" && !("open" in attrs)) return true;
    const style = attrs.style ?? "";
    if (/display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\s*;|\s*$)/i.test(style)) return true;
    const classes = (attrs.class ?? "").toLowerCase().split(/\s+/);
    if (classes.some((token) => HIDDEN_CLASSES.has(token))) return true;
    return false;
  };

  const cleanChildren = (parent: ParsedElement, parentTag: string, stats: { redactions: number }): void => {
    const children = [...parent.childNodes];
    for (const child of children) {
      if (!isElement(child)) {
        if (child.nodeType === NodeType.COMMENT_NODE) {
          parent.removeChild(child);
          removed.count += 1;
        }
        continue;
      }
      const originalTag = tagOf(child);
      if (!originalTag || DROP_TAGS.has(originalTag)) {
        parent.removeChild(child);
        removed.count += 1;
        continue;
      }
      const rawAttrs = lowerAttributes(child);
      if (isHiddenElement(child, originalTag, rawAttrs)) {
        parent.removeChild(child);
        removed.count += 1;
        continue;
      }
      let tag = originalTag;
      if (!ALLOWED_TAGS.has(tag)) {
        // Unknown/custom elements become neutral containers so structure and
        // structural selectors stay consistent with the serialized snapshot.
        child.rawTagName = "div";
        tag = "div";
      }
      cleanAttributes(child, tag, rawAttrs, stats);
      cleanChildren(child, tag, stats);
    }
  };

  const cleanupStats = { redactions: 0 };
  cleanChildren(root, "", cleanupStats);

  // ── Pass 2: bounded serialization + selector candidates ───────────────────
  const parts: string[] = [];
  let length = 0;
  const serializeStats: SanitizeStats = {
    inputBytes: Buffer.byteLength(input, "utf8"),
    outputBytes: 0,
    elements: 0,
    removedElements: removed.count,
    redactions: cleanupStats.redactions,
    truncated: false,
  };
  const selectors: SelectorCandidate[] = [];
  const seenSelectors = new Set<string>();

  const emit = (chunk: string): void => {
    parts.push(chunk);
    length += chunk.length;
  };

  const escapeText = (value: string): string => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const escapeAttr = (value: string): string => escapeText(value).replace(/"/g, "&quot;");

  const serializeAttrs = (el: ParsedElement): string => {
    const attrs = lowerAttributes(el);
    const keys = Object.keys(attrs);
    const ordered: string[] = [];
    for (const key of ATTR_ORDER) if (key in attrs) ordered.push(key);
    for (const key of keys.sort()) if (!ordered.includes(key)) ordered.push(key);
    let output = "";
    for (const key of ordered) {
      const value = attrs[key] ?? "";
      output += value === "" ? ` ${key}` : ` ${key}="${escapeAttr(value)}"`;
    }
    return output;
  };

  const collectSelector = (el: ParsedElement, tag: string): void => {
    if (selectors.length >= maxSelectors) return;
    const attrs = lowerAttributes(el);
    const hasStrong =
      Boolean(attrs.id) ||
      TEST_ATTRIBUTES.some((attr) => Boolean(attrs[attr])) ||
      Boolean(attrs["aria-label"]);
    const interactive = INTERACTIVE_TAGS.has(tag) || INTERACTIVE_ROLES.has(attrs.role ?? "");
    if (!hasStrong && !interactive) return;

    const candidates = buildSelectorCandidates(el).filter(isSafeSelector);
    const primary = candidates[0];
    if (!primary || seenSelectors.has(primary)) return;

    const rawLabel = describeElement(el);
    const redactedLabel = redactSensitiveText(rawLabel);
    serializeStats.redactions += redactedLabel.count;
    let label = collapseWhitespace(redactedLabel.text);
    if (label.length > 60) {
      const cut = label.slice(0, 57);
      const lastSpace = cut.lastIndexOf(" ");
      label = `${(lastSpace > 32 ? cut.slice(0, lastSpace) : cut).trim()}…`;
    }
    if (!label) {
      const testId = TEST_ATTRIBUTES.map((attr) => attrs[attr]).find(Boolean);
      label = testId ?? attrs.id ?? tag;
    }
    if (!label && !interactive) return;

    seenSelectors.add(primary);
    selectors.push({ selector: primary, tag, label: label || tag, interactive });
  };

  const serializeNode = (node: Node, parentTag: string): void => {
    if (length >= maxChars) {
      serializeStats.truncated = true;
      return;
    }
    if (!isElement(node)) {
      if (node.nodeType !== NodeType.TEXT_NODE) return;
      if (parentTag === "textarea") return;
      const collapsed = collapseWhitespace(node.text);
      if (!collapsed) return;
      // Drop doctype remnants that the parser surfaces as root text.
      if (/^<!doctype/i.test(collapsed)) return;
      const redacted = redactSensitiveText(collapsed);
      serializeStats.redactions += redacted.count;
      let text = redacted.text;
      const remaining = maxChars - length;
      if (text.length > remaining) {
        text = text.slice(0, Math.max(0, remaining));
        serializeStats.truncated = true;
      }
      if (text) emit(escapeText(text));
      return;
    }

    const tag = tagOf(node);
    if (!tag || !ALLOWED_TAGS.has(tag)) return;
    if (serializeStats.elements >= maxElements) {
      serializeStats.truncated = true;
      return;
    }
    serializeStats.elements += 1;

    emit(`<${tag}${serializeAttrs(node)}>`);
    collectSelector(node, tag);
    if (VOID_TAGS.has(tag)) return;

    for (const child of node.childNodes) {
      if (length >= maxChars) {
        serializeStats.truncated = true;
        break;
      }
      serializeNode(child, tag);
    }
    emit(`</${tag}>`);
  };

  for (const child of root.childNodes) {
    if (length >= maxChars) {
      serializeStats.truncated = true;
      break;
    }
    serializeNode(child, "");
  }

  const html = parts.join("");
  serializeStats.outputBytes = Buffer.byteLength(html, "utf8");

  return { html, selectors, stats: serializeStats };
}
