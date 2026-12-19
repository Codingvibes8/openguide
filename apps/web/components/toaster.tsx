"use client";

import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      theme="dark"
      position="bottom-right"
      closeButton
      toastOptions={{
        style: {
          background: "#101823",
          border: "1px solid #26364c",
          color: "#e2eaf4",
        },
        className: "font-sans",
      }}
    />
  );
}
