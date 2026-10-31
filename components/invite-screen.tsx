import type { ReactNode } from "react";
import { CODING_TOOLS, openIntoEditorPath } from "../lib/assessment.ts";
import type { ClientSource } from "../lib/editor-commands.ts";
import { formatDeadline } from "../lib/invite/deadline.ts";
import type { Invite } from "../lib/invite/schema.ts";
import { endsAtMs } from "../lib/invite/timer.ts";
import type { InviteView } from "../lib/invite/view.ts";
import type { Organisation } from "../lib/settings/organisation-defaults.ts";
import { AutoRefresh } from "./auto-refresh.tsx";
import { BootingPanel } from "./booting-panel.tsx";
import type { WorkspaceEntry } from "./instructions-tab.tsx";
import { Notice } from "./notice.tsx";
import { StartFlow } from "./start-flow.tsx";
import { WorkspacePanel } from "./workspace-panel.tsx";

interface InviteScreenProps {
  readonly invite: Invite;
  readonly view: Exclude<InviteView, "submitted">;
  readonly now: Date;
  readonly timeLimitMs: number;
  /** Where the connect command gets the client and which app it talks to. */
  readonly clientSource: ClientSource;
  /** Settings > Organisation: whom an expired candidate contacts, how long the video is kept. */
  readonly organisation: Organisation;
  /** The assessment's Setup switched Desktop editors off (default false). */
  readonly isBrowserOnly?: boolean;
  /** A test run's Live activity under the steps (app/c/[token]/page.tsx); null for a candidate. */
  readonly capture?: ReactNode;
}

function Workspace({ invite, now, timeLimitMs, clientSource, isBrowserOnly = false, capture = null }: Omit<InviteScreenProps, "view" | "organisation">) {
  const { state } = invite;
  if (state.status !== "active" && state.status !== "resetting") return null;
  const isResetting = state.status === "resetting";
  const workspace = state.status === "active" ? state.workspace : null;
  const entry: WorkspaceEntry | null =
    workspace === null
      ? null
      : { token: invite.token, openHref: openIntoEditorPath(invite.token), source: clientSource, hasDesktopAccess: workspace.ssh !== null && !isBrowserOnly, isBrowserOnly };
  return (
    // Remount on every saved change so client state (errors, pending) never outlives the invite it was for.
    <WorkspacePanel
      key={invite.version}
      token={invite.token}
      entry={entry}
      isResetting={isResetting}
      lastError={isResetting || state.status !== "active" ? null : state.lastError}
      endsAtMs={state.startedAt === null ? null : endsAtMs(state.startedAt, timeLimitMs)}
      timeLimitMs={timeLimitMs}
      serverNowMs={now.getTime()}
      tools={CODING_TOOLS}
      capture={capture}
    />
  );
}

/** When the running boot started; undefined once the invite has moved on. */
function bootStartedAtMs({ state }: Invite): number | undefined {
  return state.status === "booting" ? Date.parse(state.since) : undefined;
}

/** Picks the candidate screen for where the invite stands. */
export function InviteScreen({ invite, view, now, timeLimitMs, clientSource, organisation, isBrowserOnly = false, capture = null }: InviteScreenProps) {
  switch (view) {
    case "expired":
      return (
        <Notice title="This invitation has expired">
          <p>
            The deadline was {formatDeadline(new Date(invite.deadline))}. Please contact {organisation.companyName} at{" "}
            <a href={`mailto:${organisation.contactEmail}`}>{organisation.contactEmail}</a> if you still want to take the assessment.
          </p>
        </Notice>
      );
    case "start":
      return (
        <StartFlow
          token={invite.token}
          version={invite.version}
          lastError={invite.state.status === "invited" ? invite.state.lastError : null}
          timeLimitMs={timeLimitMs}
          retentionMonths={organisation.retentionMonths}
          isBrowserOnly={isBrowserOnly}
        />
      );
    case "booting":
      return (
        <>
          {/* A reload counts on from the boot's start, not from zero. */}
          <BootingPanel timeLimitMs={timeLimitMs} startedAtMs={bootStartedAtMs(invite)} serverNowMs={now.getTime()} />
          <AutoRefresh />
        </>
      );
    case "workspace":
      return <Workspace invite={invite} now={now} timeLimitMs={timeLimitMs} clientSource={clientSource} isBrowserOnly={isBrowserOnly} capture={capture} />;
    case "submitting":
      return (
        <Notice title="Submitting…">
          <p className="muted">We&apos;re saving your work. The page moves on by itself.</p>
          <AutoRefresh />
        </Notice>
      );
  }
}
