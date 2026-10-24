import { initialsOf } from "../../lib/submissions/reviewers.ts";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

/** Round avatars before the rest fold into "+2". */
const SHOWN_AVATARS = 3;
const DASH = "—";

/** The reviewers' initials in small round avatars; the full names on hover and for screen readers. */
export function ReviewersCell({ names, className }: { readonly names: readonly string[]; readonly className?: string }) {
  if (names.length === 0) {
    return (
      <td className={className}>
        <span className="submissions-sub">{DASH}</span>
      </td>
    );
  }
  const hidden = names.length - SHOWN_AVATARS;
  return (
    <td className={className}>
      <span className="submissions-reviewers" role="img" aria-label={TEXT.reviewedBy(names)} title={names.join(", ")}>
        {names.slice(0, SHOWN_AVATARS).map((name) => (
          <span key={name} className="submissions-avatar" aria-hidden="true">
            {initialsOf(name)}
          </span>
        ))}
        {hidden > 0 ? (
          <span className="submissions-avatar is-more" aria-hidden="true">
            {TEXT.moreReviewers(hidden)}
          </span>
        ) : null}
      </span>
    </td>
  );
}
