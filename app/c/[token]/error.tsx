"use client";

import { USER_MESSAGES } from "../../../lib/services/errors.ts";

interface CandidateErrorProps {
  /** Re-fetches and re-renders the segment (Next.js 16.3+). */
  readonly retry: () => void;
}

/** Anything unexpected while loading the candidate page: a plain message and a retry. */
export default function CandidateError({ retry }: CandidateErrorProps) {
  return (
    <section className="card">
      <h2>Something went wrong</h2>
      <p>{USER_MESSAGES.unexpected}</p>
      <button type="button" className="button start" onClick={retry}>Try again</button>
    </section>
  );
}
