import { getAppUrl } from "@/lib/env";
import { OverviewClient } from "./overview-client";

export const metadata = { title: "Overview" };

export default function OverviewPage() {
  return <OverviewClient appUrl={getAppUrl()} />;
}
