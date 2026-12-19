import { BuilderClient } from "./builder-client";

export const metadata = { title: "Visual builder" };

export default async function BuilderPage({
  params,
}: {
  params: Promise<{ flowId: string }>;
}) {
  const { flowId } = await params;
  return <BuilderClient flowId={flowId} />;
}
