import type { Metadata } from "next";
import { CHALLENGE_TEXT } from "../../../components/admin/challenges/texts.ts";
import { ChallengesView } from "../../../components/admin/challenges/challenges-view.tsx";
import { challengeCards, CHALLENGES_PATH } from "../../../lib/challenges/catalog.ts";
import { ALL_INVITE_STATUSES } from "../../../lib/invite/stage.ts";
import { reviewerStores } from "../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../lib/server/reviewer-session.ts";
import "./challenges.css";

export const dynamic = "force-dynamic";

/** "Assessments · Coding Assessment" in the browser tab. */
export const metadata: Metadata = { title: CHALLENGE_TEXT.title };

/** The Challenges list: one card per challenge (there is always at least the default), archived ones under a toggle. */
export default async function ChallengesPage() {
  await requireReviewer(CHALLENGES_PATH);
  const stores = reviewerStores();
  const [invites, challenges, roles] = await Promise.all([stores.invites.listByStatus(ALL_INVITE_STATUSES), stores.challenges.list(), stores.roles.list()]);
  return <ChallengesView cards={challengeCards(challenges, invites, roles)} roles={roles.map((role) => role.title)} />;
}
