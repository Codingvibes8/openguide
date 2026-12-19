import type { HTMLElement as ParsedElement } from "node-html-parser";
import {
  attrValueForSelector,
  isSimpleIdent,
  isStableClassToken,
  TEST_ATTRIBUTES,
} from "./selector-safety";

export const INTERACTIVE_TAGS = new Set([
  "a",
  "button",
  "input",
  "select",
  "textarea",
  "summary",
  "details",
  "label",
  "option",
]);

export const INTERACTIVE_ROLES = new Set([
  "button",
  "link",
  "tab",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "checkbox",
  "switch",
  "radio",
  "option",
  "combobox",
  "searchbox",
  "textbox",
  "slider",
  "spinbutton",
]);

const TAG_NAME = /^[a-z][a-z0-9-]{0,40}$/;
const FORM_TAGS = new Set(["input", "select", "textarea", "button", "form", "fieldset", "output"]);

function lowerTag(el: ParsedElement): string {
  return (el.rawTagName ?? "").toLowerCase();
}

function attr(el: ParsedElement, name: string): string | undefined {
  return el.getAttribute(name);
}

interface SiblingInfo {
  nth: number;
  count: number;
}

function nthOfType(el: ParsedElement): SiblingInfo {
  const tag = lowerTag(el);
  const parent = el.parentNode;
  if (!parent) return { nth: 1, count: 1 };
  let nth = 1;
  let count = 0;
  for (const sibling of parent.childNodes) {
    if (sibling.nodeType !== 1) continue;
    const siblingTag = ((sibling as ParsedElement).rawTagName ?? "").toLowerCase();
    if (siblingTag !== tag) continue;
    count += 1;
    if (sibling === el) nth = count;
  }
  return { nth, count };
}

function isAncestorAnchor(el: ParsedElement): string | null {
  const tag = lowerTag(el);
  if (!TAG_NAME.test(tag)) return null;
  const id = attr(el, "id");
  if (id && isSimpleIdent(id)) return `#${id}`;
  for (const testAttr of TEST_ATTRIBUTES) {
    const value = attrValueForSelector(attr(el, testAttr));
    if (value) return `${tag}[${testAttr}="${value}"]`;
  }
  return null;
}

/**
 * Structural fallback path built from tag names and `:nth-of-type()`. Anchors
 * at the nearest ancestor with a stable id/test attribute or at `<body>`.
 */
export function buildStructuralSelector(el: ParsedElement): string {
  const parts: string[] = [];
  let current: ParsedElement | null = el;
  let depth = 0;

  while (current && depth < 8) {
    const tag = lowerTag(current);
    if (!TAG_NAME.test(tag)) break;

    if (current !== el) {
      const anchor = isAncestorAnchor(current);
      if (anchor) {
        parts.unshift(anchor);
        return parts.join(" > ");
      }
    }

    const info = nthOfType(current);
    parts.unshift(info.count > 1 ? `${tag}:nth-of-type(${info.nth})` : tag);

    if (tag === "body" || tag === "html") break;
    current = current.parentNode;
    depth += 1;
  }

  return parts.join(" > ");
}

/**
 * Ordered selector candidates for an element in the sanitized snapshot.
 * Most resilient first (id, test attributes, aria-label, name, classes),
 * structural path last.
 */
export function buildSelectorCandidates(el: ParsedElement): string[] {
  const tag = lowerTag(el);
  if (!TAG_NAME.test(tag)) return [];
  const candidates: string[] = [];
  const push = (selector: string): void => {
    if (selector && !candidates.includes(selector)) candidates.push(selector);
  };

  const id = attr(el, "id");
  if (id && isSimpleIdent(id)) push(`#${id}`);

  for (const testAttr of TEST_ATTRIBUTES) {
    const value = attrValueForSelector(attr(el, testAttr));
    if (value) push(`${tag}[${testAttr}="${value}"]`);
  }

  const ariaLabel = attrValueForSelector(attr(el, "aria-label"));
  if (ariaLabel && ariaLabel.length <= 60) push(`${tag}[aria-label="${ariaLabel}"]`);

  if (FORM_TAGS.has(tag)) {
    const name = attrValueForSelector(attr(el, "name"));
    if (name && name.length <= 60) push(`${tag}[name="${name}"]`);
  }

  const classes = (attr(el, "class") ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .filter(isStableClassToken)
    .slice(0, 3);
  const first = classes[0];
  const second = classes[1];
  if (first) push(`${tag}.${first}`);
  if (first && second) push(`${tag}.${first}.${second}`);
  if (second) push(`${tag}.${second}`);

  push(buildStructuralSelector(el));
  return candidates;
}

/** Human-friendly label used in prompts and fallback steps. */
export function describeElement(el: ParsedElement): string {
  for (const name of ["aria-label", "title", "placeholder", "alt", "name"]) {
    const value = attr(el, name)?.trim();
    if (value) return value.replace(/\s+/g, " ").slice(0, 80);
  }
  const labelId = attr(el, "for");
  if (labelId) {
    const root = getRoot(el);
    const label = root?.querySelectorAll("label").find((node) => (attr(node, "for") ?? "").toLowerCase() === labelId.toLowerCase());
    const labelText = label?.text.trim().replace(/\s+/g, " ");
    if (labelText) return labelText.slice(0, 80);
  }
  const text = el.text.trim().replace(/\s+/g, " ");
  if (text) return text.slice(0, 80);
  const value = attr(el, "value")?.trim();
  if (value) return value.slice(0, 80);
  return "";
}

function getRoot(el: ParsedElement): ParsedElement | null {
  let current: ParsedElement | null = el;
  while (current?.parentNode) current = current.parentNode;
  return current;
}
