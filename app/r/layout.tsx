import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./reviewer.css";

export const metadata: Metadata = {
  title: "Coding Assessment reviews",
};

/** Reviewer pages: wider than the candidate pages, same look. */
export default function ReviewerLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="reviewer">{children}</div>;
}
