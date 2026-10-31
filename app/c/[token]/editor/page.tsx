import { redirect } from "next/navigation";
import { EditorClosed, EditorWindow } from "../../../../components/editor-window.tsx";
import { candidatePath, openIntoEditorPath } from "../../../../lib/assessment.ts";
import { hasStatus } from "../../../../lib/invite/schema.ts";
import { appContext, loadInviteForPage } from "../../../../lib/server/app-context.ts";
import { withdrawnOrNotFound } from "../../../../lib/server/withdrawn-screen.ts";
import "../../../start.css";

export const dynamic = "force-dynamic";

interface EditorPageProps {
  readonly params: Promise<{ token: string }>;
}

/**
 * The browser editor's own tab: Open workspace posts to the open route, which starts the
 * clock and lands here. A GET never changes the clock: once it runs, VS Code across the
 * window under the app's top bar; before that, the open route's start button; once the assessment is
 * submitted (by the candidate or at time up), three lines instead of VS Code's reconnect
 * spinner. Anything else leads back to the assessment page, which explains it.
 */
export default async function EditorPage({ params }: EditorPageProps) {
  const { token } = await params;
  const { deps } = appContext();
  const invite = await loadInviteForPage(deps, token);
  if (invite === null) return <div className="start-page">{await withdrawnOrNotFound(deps, token)}</div>;
  if (hasStatus(invite, "submitting") || hasStatus(invite, "submitted")) return <EditorClosed />;
  if (!hasStatus(invite, "active") || invite.state.workspace === null) redirect(candidatePath(invite.token));
  if (invite.state.startedAt === null) redirect(openIntoEditorPath(invite.token));
  return <EditorWindow url={invite.state.workspace.url} />;
}
