/**
 * The pages the speed harness measures, with ids taken from the store the env points at: every
 * admin page (each tab) and every candidate page. Prints JSON: [{ label, path }].
 *
 *   STORAGE_BACKEND=supabase node --env-file-if-exists=.env.local scripts/speed/targets.ts
 */
import { hasStatus, type Invite } from "../../lib/invite/schema.ts";
import { ALL_INVITE_STATUSES } from "../../lib/invite/stage.ts";
import { SETTINGS_NAV_SECTIONS, settingsPath } from "../../lib/admin/settings.ts";
import { CHALLENGE_TABS, CHALLENGES_PATH, challengePath, NEW_CHALLENGE_PATH } from "../../lib/challenges/catalog.ts";
import { loadConfig } from "../../lib/config.ts";
import { reviewIdFor } from "../../lib/review/identity.ts";
import { REVIEW_TABS, reviewPath } from "../../lib/review/tabs.ts";
import { createStores } from "../../lib/storage/stores.ts";

export interface SpeedTarget {
  readonly label: string;
  readonly path: string;
}

const ADMIN_STATIC: readonly SpeedTarget[] = [
  { label: "Dashboard", path: "/r/dashboard" },
  { label: "Roles", path: "/r/roles" },
  { label: "Submissions", path: "/r/submissions" },
  { label: "Assessments", path: CHALLENGES_PATH },
  { label: "New assessment", path: NEW_CHALLENGE_PATH },
  ...SETTINGS_NAV_SECTIONS.map((section) => ({ label: `Settings: ${section.label}`, path: section.href })),
  { label: "Settings: Emails › invitation", path: `${settingsPath("emails")}/invitation` },
];

const bySubmitted = (a: Invite, b: Invite) => (hasStatus(b, "submitted") ? Date.parse(b.state.submittedAt) : 0) - (hasStatus(a, "submitted") ? Date.parse(a.state.submittedAt) : 0);

export async function speedTargets(): Promise<readonly SpeedTarget[]> {
  const stores = createStores(loadConfig().storage);
  const [invites, roles, challenges] = await Promise.all([stores.invites.listByStatus(ALL_INVITE_STATUSES), stores.roles.list(), stores.challenges.list()]);
  const listed = invites.filter((invite) => invite.removedAt === null && !invite.isTest);
  const submitted = listed.filter((invite) => hasStatus(invite, "submitted")).toSorted(bySubmitted)[0] ?? null;
  const role = roles[0] ?? null;
  const challenge = challenges[0] ?? null;
  const reviewId = submitted === null ? null : reviewIdFor(submitted.token);
  return [
    ...ADMIN_STATIC,
    ...(role === null ? [] : [{ label: "Role board", path: `/r/roles/${role.id}` }, { label: "Role settings", path: `/r/roles/${role.id}/settings` }]),
    ...(challenge === null ? [] : CHALLENGE_TABS.map((tab) => ({ label: `Assessment: ${tab}`, path: challengePath(challenge.id, tab) }))),
    ...(reviewId === null ? [] : REVIEW_TABS.map((tab) => ({ label: `Review: ${tab}`, path: reviewPath(reviewId, tab) }))),
    ...(submitted === null
      ? []
      : [
          { label: "Candidate: start", path: `/c/${submitted.token}` },
          { label: "Candidate: dashboard", path: `/c/${submitted.token}/dashboard` },
          { label: "Candidate: walkthrough", path: `/c/${submitted.token}/walkthrough` },
          { label: "Candidate: record", path: `/c/${submitted.token}/record` },
          { label: "Candidate: done", path: `/c/${submitted.token}/done` },
        ]),
  ];
}

if (import.meta.main) console.log(JSON.stringify(await speedTargets(), null, 2));
