import Link from "next/link";
import { REVIEW_TEXT } from "./texts.ts";

/** The banner on a test run's report: what it is, and the way back to Test runs. */
export function TestRunBanner({ name, backHref }: { readonly name: string; readonly backHref: string }) {
  return (
    <p className="review-test-run" role="note">
      <span>
        <strong>{REVIEW_TEXT.testRun(name)}</strong> {REVIEW_TEXT.testRunNote}
      </span>
      <Link href={backHref} className="review-test-run-back">
        {REVIEW_TEXT.backToTryItOut}
      </Link>
    </p>
  );
}
