import { USER_MESSAGES } from "../lib/services/errors.ts";
import { Notice } from "./notice.tsx";

/** What a withdrawn candidate's link shows: a sentence and whom to write to (Settings > Organisation, Candidate contact). */
export function WithdrawnScreen({ contact }: { readonly contact: string }) {
  return (
    <Notice title={USER_MESSAGES.withdrawnTitle}>
      <p>{USER_MESSAGES.withdrawn}</p>
      <p className="muted">
        {USER_MESSAGES.withdrawnContact} <a href={`mailto:${contact}`}>{contact}</a>.
      </p>
    </Notice>
  );
}
