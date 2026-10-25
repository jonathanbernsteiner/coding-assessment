import { redirect } from "next/navigation";
import { CHALLENGES_PATH } from "../../../../lib/challenges/catalog.ts";

/** The old Settings > Challenges list: each assessment's Configuration tab has its settings and image state. */
export default function ChallengeSettingsRedirect() {
  redirect(CHALLENGES_PATH);
}
