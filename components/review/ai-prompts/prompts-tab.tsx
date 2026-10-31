import type { AiPromptsRecord, AiSession, AiTool } from "../../../lib/ai-prompts/schema.ts";
import { alsoDetectedOf } from "../../../lib/review/prompts-count.ts";
import { type ConversationPage, conversationPage, PROMPTS_PAGE, shownOf } from "../../../lib/review/prompts-turns.ts";
import { activeToolOf, promptsPath, sessionBreakText, type SessionPick, sessionPickOf, sessionsOf, sessionTabsOf, toolTabsOf } from "../../../lib/review/prompts-view.ts";
import { ButtonLink } from "../../admin/ui/button.tsx";
import { EmptyState } from "../../admin/ui/empty-state.tsx";
import { Segments } from "./segments.tsx";
import { AlsoDetected } from "./also-detected.tsx";
import { PromptTurn } from "./prompt-turn.tsx";
import { PromptsIcon } from "./prompts-icons.tsx";
import { PROMPTS_TEXT } from "./texts.ts";
import "./prompts.css";

interface PromptsTabProps {
  readonly reviewId: string;
  /** Null when nothing was collected: before the submit, an older submission, or the hosted table missing. */
  readonly record: AiPromptsRecord | null;
  readonly isSubmitted: boolean;
  /** `?tool=`, `?session=` and `?shown=` from the URL. */
  readonly toolParam: AiTool | null;
  readonly sessionParam: string | undefined;
  readonly shownParam: string | undefined;
}

function Conversation({ page, isAll }: { readonly page: ConversationPage; readonly isAll: boolean }) {
  return (
    <div className="prompts-thread">
      {page.sessions.map(({ session, index, turns }) => (
        <section key={session.sessionId} className="prompts-session" aria-label={sessionBreakText(index, session.startedAt)}>
          {isAll ? <p className="prompts-session-break">{sessionBreakText(index, session.startedAt)}</p> : null}
          {turns.map((turn, position) => (
            <PromptTurn key={position} turn={turn} />
          ))}
        </section>
      ))}
    </div>
  );
}

function Empty({ record, isSubmitted }: Pick<PromptsTabProps, "record" | "isSubmitted">) {
  if (!isSubmitted) return <EmptyState icon={<PromptsIcon />} title={PROMPTS_TEXT.notYet} />;
  if (record === null) return <EmptyState icon={<PromptsIcon />} title={PROMPTS_TEXT.notCollected} text={PROMPTS_TEXT.notCollectedHint} />;
  return <EmptyState icon={<PromptsIcon />} title={PROMPTS_TEXT.empty} text={PROMPTS_TEXT.emptyHint} />;
}

const picked = (sessions: readonly AiSession[], pick: SessionPick) =>
  pick === "all" ? sessions.map((session, index) => ({ session, index })) : sessions.flatMap((session, index) => (index === pick ? [{ session, index }] : []));

/**
 * Every conversation the candidate had with the coding tools inside the workspace. It shows the
 * tools with the candidate's prompt counts, also detected tools, sessions,
 * prompts and replies, Show more, the first 40 prompts then Load more. Read only: nothing is scored.
 */
export function PromptsTab({ reviewId, record, isSubmitted, toolParam, sessionParam, shownParam }: PromptsTabProps) {
  const tools = record === null ? [] : toolTabsOf(record);
  const active = activeToolOf(tools, toolParam);
  if (record === null || active === null) {
    return (
      <section className="prompts-empty" aria-label={PROMPTS_TEXT.label}>
        <Empty record={record} isSubmitted={isSubmitted} />
      </section>
    );
  }
  const sessions = sessionsOf(record, active);
  const pick = sessionPickOf(sessionParam, sessions.length);
  const shown = shownOf(shownParam);
  const page = conversationPage(picked(sessions, pick), shown);
  const sessionTabs = sessionTabsOf(reviewId, active, sessions.length);
  const toolItems = tools.map((tab) => ({ id: tab.tool, label: tab.label, href: promptsPath(reviewId, tab.tool), count: tab.prompts }));
  return (
    <section className="dx-card prompts" aria-label={PROMPTS_TEXT.label}>
      <div className="prompts-tools">
        <Segments kind="tools" label={PROMPTS_TEXT.toolsLabel} items={toolItems} activeId={active} />
        <AlsoDetected tools={alsoDetectedOf(record)} />
      </div>
      {sessionTabs.length === 0 ? null : (
        <div className="prompts-sessions">
          <Segments kind="sessions" label={PROMPTS_TEXT.sessionsLabel} items={sessionTabs} activeId={pick === "all" ? "all" : String(pick)} />
        </div>
      )}
      <p className="prompts-source">{PROMPTS_TEXT.source}</p>
      <Conversation page={page} isAll={pick === "all" && sessions.length > 1} />
      {page.remaining === 0 ? null : (
        <div className="prompts-more">
          <ButtonLink href={promptsPath(reviewId, active, pick, shown + PROMPTS_PAGE)} scroll={false} size="sm">
            {PROMPTS_TEXT.loadMore(page.remaining)}
          </ButtonLink>
        </div>
      )}
      {record.unreadable.length === 0 ? null : <p className="prompts-unreadable">{PROMPTS_TEXT.unreadable(record.unreadable.join("; "))}</p>}
    </section>
  );
}
