"use client";

import { USER_MESSAGES } from "../../../lib/services/errors.ts";

interface CandidateErrorProps {
  readonly reset: () => void;
}

/** Anything unexpected while loading the candidate page: a plain message and a retry. */
export default function CandidateError({ reset }: CandidateErrorProps) {
  return (
    <section className="card">
      <h2>Something went wrong</h2>
      <p>{USER_MESSAGES.unexpected}</p>
      <button type="button" className="button start" onClick={reset}>Try again</button>
    </section>
  );
}
