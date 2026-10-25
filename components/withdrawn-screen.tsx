import { SUPPORT_EMAIL } from "../lib/assessment.ts";
import { USER_MESSAGES } from "../lib/services/errors.ts";
import { Notice } from "./notice.tsx";

export function WithdrawnScreen({ replyTo }: { readonly replyTo: string | null }) {
  const contact = replyTo ?? SUPPORT_EMAIL;
  return (
    <Notice title={USER_MESSAGES.withdrawnTitle}>
      <p>{USER_MESSAGES.withdrawn}</p>
      <p className="muted">
        {USER_MESSAGES.withdrawnContact} <a href={`mailto:${contact}`}>{contact}</a>.
      </p>
    </Notice>
  );
}
