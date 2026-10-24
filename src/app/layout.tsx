import type { Metadata } from "next";
import "./globals.css";
import { ClientShell } from "./client-shell";

export const metadata: Metadata = {
  title: "Personal AI Representative — Telegram Edition",
  description: "Production-ready personal AI communication platform for Telegram with Amharic and English support.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-neutral-100 text-neutral-900 antialiased min-h-screen">
        <ClientShell>{children}</ClientShell>
      </body>
    </html>
  );
}
