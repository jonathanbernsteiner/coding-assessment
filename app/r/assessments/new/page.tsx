import { NewChallengeForm } from "../../../../components/admin/challenges/new-challenge-form.tsx";
import { CHALLENGE_TEXT } from "../../../../components/admin/challenges/texts.ts";
import { PageTop } from "../../../../components/admin/page-top.tsx";
import { CHALLENGES_PATH, NEW_CHALLENGE_PATH } from "../../../../lib/challenges/catalog.ts";
import { loadConfig } from "../../../../lib/config.ts";
import { firstNameOf } from "../../../../lib/dashboard/cards.ts";
import { reviewerStores } from "../../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../../lib/server/reviewer-session.ts";
import "../challenges.css";

export const dynamic = "force-dynamic";

/** New challenge (ref 25): "Hi, <first name>", the zip drop zone, "Attach role", send. */
export default async function NewChallengePage() {
  const actor = await requireReviewer(NEW_CHALLENGE_PATH);
  const firstName = actor.kind === "member" ? firstNameOf(actor.member.name) : null;
  const roles = await reviewerStores().roles.list();
  // Hosted, the zip goes straight into the bucket (a Vercel function takes 4.5 MB at most); local files take the multipart route.
  const mode = loadConfig().storage.backend === "local" ? "server" : "direct";
  return (
    <div className="dx-page">
      <PageTop crumbs={[{ label: CHALLENGE_TEXT.back, href: CHALLENGES_PATH }]} current={CHALLENGE_TEXT.newPage.title} isPageTitle={false} />
      <div className="dx-body new-challenge-page">
        <h1 className="new-challenge-greeting">{CHALLENGE_TEXT.newPage.greeting(firstName)}</h1>
        <NewChallengeForm roles={roles.map((role) => role.title)} mode={mode} />
      </div>
    </div>
  );
}
