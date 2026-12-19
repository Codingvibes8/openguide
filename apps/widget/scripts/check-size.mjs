#!/usr/bin/env node
// Bundle budget gate: og.js must stay at or under 15 KB gzipped.
import { readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const BUDGET_BYTES = 15 * 1024; // 15,360 bytes
const bundlePath = fileURLToPath(new URL("../dist/og.js", import.meta.url));

let raw;
try {
  raw = readFileSync(bundlePath);
} catch {
  console.error(`[widget:size] dist/og.js not found. Run "vite build" first.`);
  process.exit(1);
}

const gzip = gzipSync(raw, { level: 9 });
const rawKb = (raw.length / 1024).toFixed(2);
const gzipKb = (gzip.length / 1024).toFixed(2);
const budgetKb = (BUDGET_BYTES / 1024).toFixed(0);
const delta = gzip.length - BUDGET_BYTES;

console.log("┌─────────────────────────────────────────────────────────────┐");
console.log("│ OpenGuide widget bundle budget (og.js, IIFE, production)    │");
console.log("├─────────────────────────────────────────────────────────────┤");
console.log(`│ raw             ${String(raw.length).padStart(7)} B   ${rawKb.padStart(7)} KB               │`);
console.log(`│ gzip (level 9)  ${String(gzip.length).padStart(7)} B   ${gzipKb.padStart(7)} KB               │`);
console.log(`│ budget          ${String(BUDGET_BYTES).padStart(7)} B   ${budgetKb.padStart(7)} KB               │`);
console.log(`│ headroom        ${String(-delta).padStart(7)} B   ${(Math.abs(delta) / 1024).toFixed(2).padStart(7)} KB               │`);
console.log("└─────────────────────────────────────────────────────────────┘");

if (gzip.length > BUDGET_BYTES) {
  console.error(`[widget:size] FAIL — og.js is ${Math.abs(delta)} bytes (${(Math.abs(delta) / 1024).toFixed(2)} KB) over the 15 KB gzip budget.`);
  process.exit(1);
}

console.log(`[widget:size] PASS — og.js is ${Math.abs(delta)} bytes (${(Math.abs(delta) / 1024).toFixed(2)} KB) under the 15 KB gzip budget.`);
console.log(`[widget:size] file size on disk: ${statSync(bundlePath).size} bytes`);
