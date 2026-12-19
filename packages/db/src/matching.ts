import type { TargetingCondition, TargetingRules, UserTraits } from "./types";

/** Lowercase a trait value for predictable comparisons. Missing stays undefined. */
function traitToString(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  return String(value).trim().toLowerCase();
}

function conditionMatches(condition: TargetingCondition, traits: UserTraits): boolean {
  const actual = traitToString(traits[condition.attribute]);
  const expectedRaw = condition.value;
  const expected = Array.isArray(expectedRaw) ? undefined : traitToString(expectedRaw);

  switch (condition.operator) {
    case "exists":
      return actual !== undefined && actual !== "";
    case "equals":
      return actual !== undefined && expected !== undefined && actual === expected;
    case "not_equals":
      // A missing trait is "not equal" to a concrete value.
      return expected !== undefined && actual !== expected;
    case "contains":
      return actual !== undefined && expected !== undefined && actual.includes(expected);
    case "in": {
      if (actual === undefined || !Array.isArray(expectedRaw)) return false;
      return expectedRaw.some((item) => traitToString(item) === actual);
    }
    default:
      return false;
  }
}

/**
 * Evaluate optional `all`, `any`, and `none` rule groups. Empty/absent groups
 * are ignored, and a flow with no rules matches everyone.
 */
export function matchesTargetingRules(rules: TargetingRules | null | undefined, traits: UserTraits = {}): boolean {
  if (!rules) return true;
  const all = rules.all ?? [];
  const any = rules.any ?? [];
  const none = rules.none ?? [];
  if (all.length > 0 && !all.every((condition) => conditionMatches(condition, traits))) return false;
  if (any.length > 0 && !any.some((condition) => conditionMatches(condition, traits))) return false;
  if (none.length > 0 && none.some((condition) => conditionMatches(condition, traits))) return false;
  return true;
}

/**
 * Allowed origins support:
 *   - exact origins: `https://app.example.com`, `http://localhost:3000`
 *   - wildcard subdomains: `https://*.example.com`
 *   - `*` (allow any http/https origin — intended for local development only)
 */
export function isOriginAllowed(origin: string, allowedOrigins: readonly string[]): boolean {
  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }
  if (originUrl.protocol !== "http:" && originUrl.protocol !== "https:") return false;
  const normalizedOrigin = originUrl.origin.toLowerCase();

  for (const rawPattern of allowedOrigins) {
    const pattern = rawPattern.trim();
    if (!pattern) continue;
    if (pattern === "*") return true;
    if (pattern.toLowerCase() === normalizedOrigin) return true;

    let patternUrl: URL;
    try {
      patternUrl = new URL(pattern);
    } catch {
      continue;
    }
    if (patternUrl.protocol !== originUrl.protocol) continue;
    if (patternUrl.port !== originUrl.port) continue;

    const patternHost = patternUrl.hostname.toLowerCase();
    const originHost = originUrl.hostname.toLowerCase();
    if (patternHost.startsWith("*.")) {
      const suffix = patternHost.slice(1); // ".example.com"
      if (originHost.endsWith(suffix) && originHost.length > suffix.length) return true;
    } else if (patternHost === originHost && patternUrl.origin.toLowerCase() === normalizedOrigin) {
      return true;
    }
  }
  return false;
}

/**
 * Evaluate the request Origin for a public key. If the browser did not send
 * an Origin header (same-origin GETs often omit it), fall back to the origin of
 * the page URL the widget reported.
 */
export function resolveRequestOrigin(requestOrigin: string | null | undefined, pageUrl?: string | null): string | null {
  if (requestOrigin && requestOrigin !== "null") {
    try {
      return new URL(requestOrigin).origin;
    } catch {
      return null;
    }
  }
  if (pageUrl) {
    try {
      return new URL(pageUrl).origin;
    } catch {
      return null;
    }
  }
  return null;
}

function escapeRegexChar(char: string): string {
  return /[.*+?^${}()|[\]\\]/.test(char) ? `\\${char}` : char;
}

export function globToRegExp(glob: string): RegExp {
  let source = "";
  for (const char of glob) {
    if (char === "*") source += ".*";
    else if (char === "?") source += ".";
    else source += escapeRegexChar(char);
  }
  return new RegExp(`^${source}$`);
}

function parseRegexPattern(pattern: string): { source: string; flags: string } | null {
  if (pattern.startsWith("regex:")) {
    return { source: pattern.slice("regex:".length), flags: "" };
  }
  if (pattern.startsWith("/")) {
    const lastSlash = pattern.lastIndexOf("/");
    if (lastSlash > 0) {
      const source = pattern.slice(1, lastSlash);
      const flags = pattern.slice(lastSlash + 1);
      if (/^[dgimsuvy]*$/.test(flags)) return { source, flags };
    }
  }
  return null;
}

/**
 * Match a page URL against a flow's URL pattern.
 *
 * Supported forms:
 *   - `*` or empty                  → every URL
 *   - glob (`/demo*`, `*banner=1*`) → matched against path+query, or full URL when it contains `://`
 *   - `regex:<source>`               → regular expression against full URL
 *   - `/pattern/flags`               → regular expression against full URL
 *
 * Invalid URLs and invalid regexes return false and never throw.
 */
export function matchUrlPattern(pattern: string, rawUrl: string): boolean {
  const trimmed = pattern.trim();
  if (trimmed === "" || trimmed === "*") return true;

  let target: URL;
  try {
    target = new URL(rawUrl);
  } catch {
    try {
      target = new URL(rawUrl, "http://openguide.local");
    } catch {
      return false;
    }
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") return false;

  const regexPattern = parseRegexPattern(trimmed);
  if (regexPattern) {
    try {
      const re = new RegExp(regexPattern.source, regexPattern.flags);
      return re.test(target.href) || re.test(`${target.pathname}${target.search}`);
    } catch {
      return false;
    }
  }

  const pathAndQuery = `${target.pathname}${target.search}`;
  const subject = trimmed.includes("://") ? target.href : pathAndQuery;
  try {
    return globToRegExp(trimmed).test(subject);
  } catch {
    return false;
  }
}

export interface FlowMatchContext {
  url: string;
  traits?: UserTraits;
}

/** A flow matches when both its URL pattern and its targeting rules match. */
export function matchesFlowContext(
  flow: { urlPattern: string; targetingRules?: TargetingRules | null },
  context: FlowMatchContext,
): boolean {
  return matchUrlPattern(flow.urlPattern, context.url) && matchesTargetingRules(flow.targetingRules, context.traits ?? {});
}
