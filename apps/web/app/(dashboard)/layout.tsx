import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { ProjectProvider } from "@/components/providers/project-provider";
import { isClerkEnabled } from "@/lib/env";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <ProjectProvider>
      <DashboardShell
        user={{ name: user.name, email: user.email }}
        authProvider={isClerkEnabled() ? "clerk" : "authjs"}
      >
        {children}
      </DashboardShell>
    </ProjectProvider>
  );
}
