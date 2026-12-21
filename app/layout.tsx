import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Setu — cost-tiered triage for Tier 2/3 India",
  description:
    "Setu decides how soon and where a patient needs care: a deterministic WHO/IMCI red-flag engine that runs offline, a small model for Hinglish intake, and a frontier model only when needed.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
