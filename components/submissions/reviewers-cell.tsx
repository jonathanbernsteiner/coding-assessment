import type { Reviewer } from "../../lib/submissions/reviewers.ts";
import { displayNameOf } from "../../lib/team/display-name.ts";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

const SHOWN_AVATARS = 3;
const DASH = "—";

/** One reviewer: a 24 px round avatar with their display name (the initials by default), the full name on hover; screen readers get every name from the group's label. */
function Avatar({ reviewer }: { readonly reviewer: Reviewer }) {
  return (
    <span className="submissions-avatar" data-tip={reviewer.name} aria-hidden="true">
      {displayNameOf(reviewer)}
    </span>
  );
}

/** Whoever set the decision or wrote a note, as round initials avatars side by side; "—" before the first. */
export function ReviewersCell({ reviewers, className }: { readonly reviewers: readonly Reviewer[]; readonly className?: string }) {
  if (reviewers.length === 0) {
    return (
      <td className={className}>
        <span className="submissions-sub" title={TEXT.noReviewers}>{DASH}</span>
      </td>
    );
  }
  const names = reviewers.map((reviewer) => reviewer.name);
  const hidden = names.slice(SHOWN_AVATARS);
  return (
    <td className={className}>
      <span className="submissions-reviewers" role="group" aria-label={TEXT.reviewedBy(names)}>
        {reviewers.slice(0, SHOWN_AVATARS).map((reviewer) => (
          <Avatar key={reviewer.id} reviewer={reviewer} />
        ))}
        {hidden.length > 0 ? (
          <span className="submissions-avatar is-more" data-tip={hidden.join(", ")} aria-hidden="true">
            {TEXT.moreReviewers(hidden.length)}
          </span>
        ) : null}
      </span>
    </td>
  );
}
