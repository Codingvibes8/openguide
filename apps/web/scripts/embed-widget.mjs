#!/usr/bin/env node
// Copies the built Preact widget bundle into apps/web/public/og.js so the
// Next.js app can serve it at /og.js. Builds the widget if dist is missing.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const source = join(root, "apps", "widget", "dist", "og.js");
const target = join(root, "apps", "web", "public", "og.js");

function buildWidget() {
  const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  const result = spawnSync(pnpm, ["--filter", "@openguide/widget", "build"], {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) {
    console.error("embed:widget — failed to build @openguide/widget");
    process.exit(result.status ?? 1);
  }
}

if (!existsSync(source)) {
  console.log("embed:widget — widget bundle missing, building @openguide/widget first");
  buildWidget();
}

if (!existsSync(source)) {
  console.error(`embed:widget — expected bundle at ${source}`);
  process.exit(1);
}

mkdirSync(dirname(target), { recursive: true });
copyFileSync(source, target);
const kb = (statSync(target).size / 1024).toFixed(1);
console.log(`embed:widget — copied og.js to public/og.js (${kb} KB raw)`);
