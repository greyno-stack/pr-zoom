import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "PR Zoom",
  description: "See the structure of a GitHub pull request before you read the diff.",
};

// The root layout wraps every page. It renders once on the server; only
// components marked "use client" ship JavaScript to the browser.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
