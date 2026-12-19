#!/usr/bin/env node
// Fails when explicit `any` appears in source. Keeps public boundaries honest.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const roots = ["apps", "packages", "scripts"];
const skipDirs = new Set(["node_modules", ".next", "dist", "coverage", ".turbo", "public", "migrations"]);
const exts = /\.(ts|tsx|mts|cts)$/;
const patterns = [
  { name: "explicit any annotation", re: /:\s*any\b/ },
  { name: "any cast", re: /\bas\s+any\b/ },
  { name: "any generic", re: /<\s*any\s*[,>]/ },
  { name: "any array", re: /\bany\s*\[\s*\]/ },
];

const hits = [];
function walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (skipDirs.has(entry)) continue;
    const p = join(dir, entry);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (exts.test(entry)) {
      const lines = readFileSync(p, "utf8").split(/\r?\n/);
      lines.forEach((line, i) => {
        if (line.trimStart().startsWith("//") || line.trimStart().startsWith("*")) return;
        for (const pat of patterns) {
          if (pat.re.test(line)) hits.push(`${relative(process.cwd(), p)}:${i + 1}  ${pat.name}`);
        }
      });
    }
  }
}

for (const root of roots) {
  try {
    if (statSync(root).isDirectory()) walk(root);
  } catch {
    // root absent (e.g. scripts before scaffold)
  }
}

if (hits.length > 0) {
  console.error("Explicit `any` found in source:\n" + hits.join("\n"));
  process.exit(1);
}
console.log("check:any — clean (no explicit any in source)");
