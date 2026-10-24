import type { ReactNode } from "react";
import { COMPANY } from "../lib/assessment.ts";
import { SmallScreenNote } from "./small-screen-note.tsx";

const BRAND_MARK = "/brand/logo.svg";
const BRAND_WORDMARK = "/brand/wordmark.svg";

/** The candidate pages' frame: the brand in a 48 px topbar, the page in a narrow column below. */
export function CandidateFrame({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <header className="topbar">
        <span className="brand" role="img" aria-label={COMPANY}>
          <img className="brand-mark" src={BRAND_MARK} alt="" />
          <img className="brand-wordmark" src={BRAND_WORDMARK} alt="" />
        </span>
      </header>
      <main className="page">
        <SmallScreenNote />
        {children}
      </main>
    </>
  );
}
