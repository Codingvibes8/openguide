import {
  DEFAULT_THEME,
  THEME_FONTS,
  type ProjectTheme,
  type ThemeFont,
} from "@openguide/db/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const HEX6 = /^#[0-9a-fA-F]{6}$/;

function hexColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return HEX6.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

function isThemeFont(value: unknown): value is ThemeFont {
  return typeof value === "string" && (THEME_FONTS as readonly string[]).includes(value);
}

/**
 * Coerce arbitrary JSON (DB column, API input) into a safe ProjectTheme.
 * Unknown fields are dropped, colors must be 6-digit hex, radius is clamped.
 */
export function sanitizeProjectTheme(raw: unknown): ProjectTheme {
  if (!isRecord(raw)) return { ...DEFAULT_THEME };
  const radiusRaw = typeof raw.borderRadius === "number" && Number.isFinite(raw.borderRadius)
    ? raw.borderRadius
    : DEFAULT_THEME.borderRadius;
  return {
    primaryColor: hexColor(raw.primaryColor, DEFAULT_THEME.primaryColor),
    accentColor: hexColor(raw.accentColor, DEFAULT_THEME.accentColor),
    backgroundColor: hexColor(raw.backgroundColor, DEFAULT_THEME.backgroundColor),
    textColor: hexColor(raw.textColor, DEFAULT_THEME.textColor),
    mutedTextColor: hexColor(raw.mutedTextColor, DEFAULT_THEME.mutedTextColor),
    borderRadius: Math.max(0, Math.min(32, Math.round(radiusRaw))),
    fontFamily: isThemeFont(raw.fontFamily) ? raw.fontFamily : DEFAULT_THEME.fontFamily,
  };
}

/**
 * Normalize a project's allowed-origin pattern.
 * Supports exact origins (`https://app.example.com`), wildcard subdomains
 * (`https://*.example.com`), and `*` (local development only).
 */
export function normalizeOriginPattern(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  if (!value || value.length > 200) return null;
  if (value === "*") return "*";
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (url.search || url.hash) return null;
  if (url.pathname !== "/" && url.pathname !== "") return null;
  const host = url.hostname;
  if (host.includes("*")) {
    if (!host.startsWith("*.")) return null;
    const rest = host.slice(2);
    if (!rest || rest.includes("*") || rest.startsWith(".") || rest.endsWith(".")) return null;
  }
  return url.origin;
}
