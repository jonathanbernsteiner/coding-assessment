import { redirect } from "next/navigation";
import { DoneScreen } from "../../../../components/walkthrough/done-screen.tsx";
import { walkthroughPath } from "../../../../lib/assessment.ts";
import { currentOrganisation } from "../../../../lib/server/organisation.ts";
import { loadWalkthroughPage } from "../../../../lib/server/walkthrough-page.ts";

export const dynamic = "force-dynamic";

interface DonePageProps {
  readonly params: Promise<{ token: string }>;
}

/** The end of the assessment, once the walkthrough submitted itself. */
export default async function DonePage({ params }: DonePageProps) {
  const [{ invite, challenge }, organisation] = await Promise.all([loadWalkthroughPage((await params).token), currentOrganisation()]);
  if (invite.state.walkthrough?.status !== "submitted") redirect(walkthroughPath(invite.token));
  return (
    <div className="walkthrough-page">
      <DoneScreen token={invite.token} challengeTitle={challenge.title} contact={organisation.contactEmail} />
    </div>
  );
}
