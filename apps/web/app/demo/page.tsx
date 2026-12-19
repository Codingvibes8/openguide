import type { Metadata } from "next";
import { DemoClient, type DemoScenario } from "./demo-client";

export const metadata: Metadata = {
  title: "Live demo — Northwind Analytics",
  description:
    "A fictional product page that embeds the OpenGuide widget with the seeded welcome tour, checklist, tooltip, and banner flows.",
};

interface DemoPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function DemoPage({ searchParams }: DemoPageProps) {
  const params = await searchParams;
  const preview = first(params.og_preview) === "1";
  let scenario: DemoScenario = "default";
  if (first(params.tooltip) === "1") scenario = "tooltip";
  else if (first(params.banner) === "1") scenario = "banner";
  return <DemoClient preview={preview} scenario={scenario} />;
}
