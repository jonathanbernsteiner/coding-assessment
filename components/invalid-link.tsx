import { USER_MESSAGES } from "../lib/services/errors.ts";
import { Notice } from "./notice.tsx";

export function InvalidLink() {
  return (
    <Notice title="Link not valid">
      <p>{USER_MESSAGES.invalidLink}</p>
    </Notice>
  );
}
