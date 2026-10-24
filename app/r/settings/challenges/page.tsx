import Link from "next/link";
import { CHALLENGE_TEXT } from "../../../../components/admin/challenges/texts.ts";
import { Chip } from "../../../../components/admin/ui/chip.tsx";
import { PageHeader } from "../../../../components/admin/ui/page-header.tsx";
import { Table, type TableRow } from "../../../../components/admin/ui/table.tsx";
import { settingsPath } from "../../../../lib/admin/settings.ts";
import { type ChallengeCard, challengeCards } from "../../../../lib/challenges/catalog.ts";
import { CHALLENGES } from "../../../../lib/challenges/registry.ts";
import { loadConfig, snapshotEnvName } from "../../../../lib/config.ts";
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

/** Settings > Challenges: every challenge folder, whether its workspace snapshot is set, and how to change one. */
export default async function ChallengeSettingsPage() {
  await requireReviewer(settingsPath("challenges"));
  const { snapshotIds } = loadConfig();
  const invites = await reviewerStores().invites.listByStatus(ALL_INVITE_STATUSES);
  const rows = challengeCards(CHALLENGES, invites).map((card) => rowOf(card, snapshotIds[card.id] !== undefined));
  return (
    <>
      <PageHeader title={TEXT.title} subtitle={TEXT.subtitle} />
      <Table label={TEXT.title} columns={COLUMNS} rows={rows} />
    </>
  );
}
