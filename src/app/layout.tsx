import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fitlane — Run your entire client roster from your phone",
  description:
    "Personalised workout + diet plans, auto-built from each client's stats. You just review, tweak, and send.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
