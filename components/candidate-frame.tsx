import type { ReactNode } from "react";
import { COMPANY } from "../lib/assessment.ts";
import { SmallScreenNote } from "./small-screen-note.tsx";

/** The candidate pages' frame: the company name in a top bar, the page in a narrow column below. */
export function CandidateFrame({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <header className="topbar">
        <span className="brand">{COMPANY}</span>
      </header>
      <main className="page">
        <SmallScreenNote />
        {children}
      </main>
    </>
  );
}
