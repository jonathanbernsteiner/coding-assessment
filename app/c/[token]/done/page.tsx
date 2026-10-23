import { redirect } from "next/navigation";
import { AssessmentHeader } from "../../../../components/assessment-header.tsx";
import { Notice } from "../../../../components/notice.tsx";
import { ASSESSMENT, walkthroughPath } from "../../../../lib/assessment.ts";
import { loadWalkthroughPage } from "../../../../lib/server/walkthrough-page.ts";

export const dynamic = "force-dynamic";

interface DonePageProps {
  readonly params: Promise<{ token: string }>;
}

/** The end of the assessment, once the walkthrough submitted itself. */
export default async function DonePage({ params }: DonePageProps) {
  const { invite, config } = await loadWalkthroughPage((await params).token);
  if (invite.state.walkthrough?.status !== "submitted") redirect(walkthroughPath(invite.token));
  const firstName = invite.name.split(" ")[0] ?? invite.name;

  return (
    <>
      <AssessmentHeader deadlineIso={invite.deadline} timeLimitMs={config.timeLimitMs} />
      <Notice title="Done">
        <p>Your walkthrough is submitted. Thank you, {firstName}!</p>
        <p className="muted">
          Your assessment is complete: {ASSESSMENT.company} has your code and your walkthrough. We&apos;ll get back to you by email. You can close this page.
        </p>
      </Notice>
    </>
  );
}
