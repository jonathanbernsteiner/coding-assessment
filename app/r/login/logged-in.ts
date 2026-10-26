/** The end of every login path (password, code, set-up): the session cookie, and where the form goes. Not a server action. */
import { REVIEWER_HOME, REVIEWER_LANDING, safeNextPath } from "../../../lib/server/reviewer-auth.ts";
import { setSessionCookie } from "../../../lib/server/reviewer-session.ts";
import type { FormState } from "../../../lib/team/forms.ts";

/** "/r" itself only redirects: send the browser straight on to where it lands. */
const landingOf = (path: string) => (path === REVIEWER_HOME ? REVIEWER_LANDING : path);

/** Logged in: the session cookie, and the form navigates (a redirect() here aborts the action's response stream). */
export async function loggedIn(cookie: string, next: FormDataEntryValue | null): Promise<FormState> {
  await setSessionCookie(cookie);
  return { error: null, redirectTo: landingOf(safeNextPath(next)) };
}

