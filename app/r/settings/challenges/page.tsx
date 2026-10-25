import Link from "next/link";
import { CHALLENGE_TEXT } from "../../../../components/admin/challenges/texts.ts";
import { Chip } from "../../../../components/admin/ui/chip.tsx";
import { Table, type TableRow } from "../../../../components/admin/ui/table.tsx";
import { settingsPath } from "../../../../lib/admin/settings.ts";
import { type ChallengeCard, challengeCards } from "../../../../lib/challenges/catalog.ts";
import type { Challenge } from "../../../../lib/challenges/schema.ts";
import { loadConfig, snapshotEnvName } from "../../../../lib/config.ts";
import { snapshotIdFor } from "../../../../lib/services/snapshot-gateway.ts";
import { ALL_INVITE_STATUSES } from "../../../../lib/invite/stage.ts";
import { reviewerStores } from "../../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../../lib/server/reviewer-session.ts";

export const dynamic = "force-dynamic";

const TEXT = CHALLENGE_TEXT.settings;
const COLUMNS = [
  { id: "challenge", header: TEXT.challenge, isSortable: true },
  { id: "folder", header: TEXT.folder },
  { id: "snapshot", header: TEXT.snapshot },
  { id: "invites", header: TEXT.invites, isSortable: true, align: "end" },
] as const;

/** The row's own image once the job built it; the env's WORKSPACE_SNAPSHOT_ID_<ID> still counts for a seed built by hand. */
function hasSnapshot(challenge: Challenge, snapshotIds: Readonly<Record<string, string>>): boolean {
  return snapshotIdFor(challenge, snapshotIds) !== undefined;
}

function rowOf(card: ChallengeCard, hasSnapshot: boolean): TableRow {
  return {
    id: card.id,
    cells: {
      challenge: <Link href={card.href}>{card.title}</Link>,
      folder: <code>challenges/{card.id}</code>,
      snapshot: hasSnapshot ? <Chip tone="success">{TEXT.snapshotReady}</Chip> : <Chip tone="progress" title={TEXT.snapshotMissingHint(snapshotEnvName(card.id))}>{TEXT.snapshotMissing}</Chip>,
      invites: card.inviteCount,
    },
    sortValues: { challenge: card.title, invites: card.inviteCount },
  };
}

/** Settings > Challenges: every challenge, whether its workspace snapshot is set, and where its settings are edited. */
export default async function ChallengeSettingsPage() {
  await requireReviewer(settingsPath("challenges"));
  const { snapshotIds } = loadConfig();
  const stores = reviewerStores();
  const [invites, challenges] = await Promise.all([stores.invites.listByStatus(ALL_INVITE_STATUSES), stores.challenges.list()]);
  const rows = challengeCards(challenges, invites).map((card, index) => rowOf(card, hasSnapshot(challenges[index] ?? { id: card.id, snapshotId: null, snapshotState: "pending" }, snapshotIds)));
  return (
    <>
      <h1 className="dx-settings-title">{TEXT.title}</h1>
      <p className="settings-intro">{TEXT.subtitle}</p>
      <div className="settings-table">
        <Table label={TEXT.title} columns={COLUMNS} rows={rows} />
      </div>
    </>
  );
}
