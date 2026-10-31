import type { Metadata } from "next";
import localFont from "next/font/local";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { COMPANY } from "../lib/assessment.ts";
import "./tokens.css";
import "./globals.css";
import "./markdown.css";
import "./media.css";
import "./walkthrough.css";

/** Inter from the repo, so a build needs no font download; tokens.css reads the variable. */
const inter = localFont({ src: "../public/fonts/inter-latin.woff2", weight: "100 900", variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: `${COMPANY} assessment`,
  icons: { icon: "/brand/favicon.svg" },
  // Candidate links carry their token: keep them out of search engines and Referer headers.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * Candidate pages add their top bar (app/c/layout.tsx), admin pages their sidebar (app/r/layout.tsx).
 * Every page renders per request, the start page and the 404 included: Next.js puts the response's
 * CSP nonce (proxy.ts) on its scripts only while rendering, so a page prerendered at build time would
 * have its scripts refused.
 */
export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  await connection();
  return (
    <html lang="en" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
