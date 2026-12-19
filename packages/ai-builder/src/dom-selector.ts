import {
  attrValueForSelector,
  isSafeSelector,
  isSimpleIdent,
  isStableClassToken,
  TEST_ATTRIBUTES,
} from "./selector-safety";

function uniqueMatch(doc: Document, selector: string): boolean {
  try {
    return doc.querySelectorAll(selector).length === 1;
  } catch {
    return false;
  }
}

function lowerTag(el: Element): string {
  return el.tagName.toLowerCase();
}

function nthOfType(el: Element): { nth: number; count: number } {
  const tag = lowerTag(el);
  const parent = el.parentElement;
  if (!parent) return { nth: 1, count: 1 };
  let nth = 1;
  let count = 0;
  for (const child of Array.from(parent.children)) {
    if (lowerTag(child) !== tag) continue;
    count += 1;
    if (child === el) nth = count;
  }
  return { nth, count };
}

function structuralSegment(el: Element, alwaysNth: boolean): string {
  const info = nthOfType(el);
  const tag = lowerTag(el);
  return alwaysNth || info.count > 1 ? `${tag}:nth-of-type(${info.nth})` : tag;
}

function ancestorAnchor(el: Element, doc: Document): string | null {
  const tag = lowerTag(el);
  const id = el.getAttribute("id");
  if (id && isSimpleIdent(id) && uniqueMatch(doc, `#${id}`)) return `#${id}`;
  for (const attr of TEST_ATTRIBUTES) {
    const value = attrValueForSelector(el.getAttribute(attr));
    if (!value) continue;
    const selector = `${tag}[${attr}="${value}"]`;
    if (uniqueMatch(doc, selector)) return selector;
  }
  return null;
}

function buildStructuralSelector(element: Element, doc: Document): string {
  // Preferred: shortest unique path, anchored at a stable ancestor if possible.
  const anchored: string[] = [structuralSegment(element, false)];
  let current: Element | null = element.parentElement;
  let depth = 0;
  let anchoredFound = false;
  while (current && depth < 10) {
    const tag = lowerTag(current);
    const anchor = ancestorAnchor(current, doc);
    if (anchor) {
      anchored.unshift(anchor);
      anchoredFound = true;
      break;
    }
    anchored.unshift(structuralSegment(current, false));
    if (tag === "body" || tag === "html") {
      anchoredFound = true;
      break;
    }
    current = current.parentElement;
    depth += 1;
  }
  if (anchoredFound) {
    const candidate = anchored.join(" > ");
    if (uniqueMatch(doc, candidate) && isSafeSelector(candidate)) return candidate;
  }

  // Fallback: every level qualified with :nth-of-type for guaranteed uniqueness.
  const full: string[] = [structuralSegment(element, true)];
  let ancestor: Element | null = element.parentElement;
  let fullDepth = 0;
  while (ancestor && fullDepth < 12) {
    const tag = lowerTag(ancestor);
    full.push(tag === "html" ? "html" : tag === "body" ? "body" : structuralSegment(ancestor, true));
    if (tag === "body" || tag === "html") break;
    ancestor = ancestor.parentElement;
    fullDepth += 1;
  }
  full.reverse();
  return full.join(" > ");
}

/**
 * Generate a resilient CSS selector for a clicked element in the host page.
 *
 * Strategy (most durable first):
 *   1. unique stable `#id`
 *   2. unique `data-testid` / `data-test-id` / `data-cy` / `data-qa` / `data-test`
 *   3. unique `aria-label` or form `name`
 *   4. semantic (non-utility) classes
 *   5. structural path anchored at a stable ancestor, then full nth-of-type path
 *
 * Every returned selector passes `isSafeSelector` whenever possible.
 */
export function generateSelector(element: Element): string {
  const doc = element.ownerDocument;
  const tag = lowerTag(element);
  const candidates: string[] = [];

  const id = element.getAttribute("id");
  if (id && isSimpleIdent(id)) {
    const selector = `#${id}`;
    if (uniqueMatch(doc, selector)) return selector;
    candidates.push(selector);
  }

  for (const attr of TEST_ATTRIBUTES) {
    const value = attrValueForSelector(element.getAttribute(attr));
    if (!value) continue;
    const selector = `${tag}[${attr}="${value}"]`;
    if (uniqueMatch(doc, selector)) return selector;
    candidates.push(selector);
  }

  const ariaLabel = attrValueForSelector(element.getAttribute("aria-label"));
  if (ariaLabel && ariaLabel.length <= 60) {
    const selector = `${tag}[aria-label="${ariaLabel}"]`;
    if (uniqueMatch(doc, selector)) return selector;
    candidates.push(selector);
  }

  if (["input", "select", "textarea", "button", "form", "output"].includes(tag)) {
    const name = attrValueForSelector(element.getAttribute("name"));
    if (name && name.length <= 60) {
      const selector = `${tag}[name="${name}"]`;
      if (uniqueMatch(doc, selector)) return selector;
      candidates.push(selector);
    }
  }

  const classes = Array.from(element.classList).filter(isStableClassToken).slice(0, 3);
  const first = classes[0];
  const second = classes[1];
  const classSelectors: string[] = [];
  if (first && second) classSelectors.push(`${tag}.${first}.${second}`);
  if (first) classSelectors.push(`${tag}.${first}`);
  if (second) classSelectors.push(`${tag}.${second}`);
  for (const selector of classSelectors) {
    if (uniqueMatch(doc, selector)) return selector;
    candidates.push(selector);
  }

  const structural = buildStructuralSelector(element, doc);
  const safeCandidates = candidates.filter(isSafeSelector);
  const firstSafe = safeCandidates[0];
  if (firstSafe && uniqueMatch(doc, firstSafe)) return firstSafe;
  return structural;
}

/** Returns true when the selector is safe and matches exactly one element. */
export function selectorIsUnique(selector: string, doc: Document = document): boolean {
  return isSafeSelector(selector) && uniqueMatch(doc, selector);
}

/** Build a short human-readable label for an element (used in builder UI). */
export function describeElement(element: Element): string {
  for (const attr of ["aria-label", "title", "placeholder", "alt", "name"]) {
    const value = element.getAttribute(attr)?.trim();
    if (value) return value.replace(/\s+/g, " ").slice(0, 80);
  }
  const text = (element.textContent ?? "").trim().replace(/\s+/g, " ");
  if (text) return text.slice(0, 80);
  return lowerTag(element);
}
