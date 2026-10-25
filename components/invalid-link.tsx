import { USER_MESSAGES } from "../lib/services/errors.ts";
import { Notice } from "./notice.tsx";
import { SupportLine } from "./support-line.tsx";

/** A candidate link that does not work, and whom to write to (Settings > Organisation). */
export function InvalidLink({ contact }: { readonly contact: string }) {
  return (
    <Notice title="Link not valid">
      <p>{USER_MESSAGES.invalidLink}</p>
      <SupportLine contact={contact} />
    </Notice>
  );
}
