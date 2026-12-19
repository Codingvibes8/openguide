import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Toaster } from "@/components/toaster";
import { isClerkEnabled } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "OpenGuide — Product tours that ship with your app",
    template: "%s · OpenGuide",
  },
  description:
    "Open-source, self-hostable in-app onboarding: product tours, checklists, tooltips, and announcements with a 12 KB Shadow DOM widget and a BYOK AI builder.",
  applicationName: "OpenGuide",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const document = (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-screen font-sans">
        {children}
        <Toaster />
      </body>
    </html>
  );

  if (isClerkEnabled()) {
    return <ClerkProvider>{document}</ClerkProvider>;
  }
  return document;
}
