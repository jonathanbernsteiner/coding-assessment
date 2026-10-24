import { REVIEW_TEXT } from "./texts.ts";

/** The candidate's commits as collected at submit, folded above the code; nothing when there are none. */
export function GitLog({ text }: { readonly text: string | null }) {
  const log = text?.trim() ?? "";
  if (log === "") return null;
  return (
    <details className="review-git-log">
      <summary>{REVIEW_TEXT.gitLog}</summary>
      <pre>{log}</pre>
    </details>
  );
}
