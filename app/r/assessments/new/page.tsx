import type { Metadata } from "next";
import { pageTitle } from "../../../../lib/admin/page-title.ts";
import { NewChallengeForm } from "../../../../components/admin/challenges/new-challenge-form.tsx";
import { CHALLENGE_TEXT } from "../../../../components/admin/challenges/texts.ts";
import { PageTop } from "../../../../components/admin/page-top.tsx";
import { CHALLENGES_PATH, NEW_CHALLENGE_PATH } from "../../../../lib/challenges/catalog.ts";
import { loadConfig } from "../../../../lib/config.ts";
import { reviewerStores } from "../../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../../lib/server/reviewer-session.ts";
import "../challenges.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: { absolute: pageTitle(CHALLENGE_TEXT.newPage.title, CHALLENGE_TEXT.title) } };

export default async function NewChallengePage() {
  await requireReviewer(NEW_CHALLENGE_PATH);
  const roles = await reviewerStores().roles.list();
  // Hosted, the zip goes straight into the bucket (a Vercel function takes 4.5 MB at most); local files take the multipart route.
  const mode = loadConfig().storage.backend === "local" ? "server" : "direct";
  return (
    <div className="dx-page">
      <PageTop crumbs={[{ label: CHALLENGE_TEXT.back, href: CHALLENGES_PATH }]} current={CHALLENGE_TEXT.newPage.title} isPageTitle={false} />
      <div className="dx-body dx-body--text new-challenge-page">
        <h1 className="dx-settings-title new-challenge-greeting">{CHALLENGE_TEXT.newPage.title}</h1>
        <NewChallengeForm roles={roles.map((role) => role.title)} mode={mode} />
      </div>
    </div>
  );
}
