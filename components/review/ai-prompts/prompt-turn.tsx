import { isLongText, type Turn, turnText, turnTime } from "../../../lib/review/prompts-turns.ts";
import { MarkdownView } from "../../markdown-view.tsx";
import { ShowMore } from "./show-more.tsx";
import { PROMPTS_TEXT } from "./texts.ts";
import { ToolCalls } from "./tool-calls.tsx";

/** A warm bubble at the right, its time beside it. */
function UserTurn({ turn }: { readonly turn: Turn }) {
  const text = turnText(turn);
  const time = turnTime(turn);
  return (
    <article className="prompt-turn prompt-turn--user" data-role="user">
      <div className="prompt-user-row">
        {time === null ? null : <time className="prompt-time" dateTime={turn.at ?? undefined}>{time}</time>}
        <ShowMore isLong={isLongText(text)} className="prompt-bubble">
          <p className="prompt-plain">{text}</p>
        </ShowMore>
      </div>
    </article>
  );
}

/** Prose across the column (its Markdown rendered safely) with the tool calls folded where they happened, the time under it. */
function AssistantTurn({ turn }: { readonly turn: Turn }) {
  const time = turnTime(turn);
  return (
    <article className="prompt-turn prompt-turn--assistant" data-role="assistant">
      <ShowMore isLong={isLongText(turnText(turn))} className="prompt-reply">
        <div className="prompt-parts">
          {turn.parts.map((part, index) => (part.kind === "text" ? <MarkdownView key={index} text={part.text} /> : <ToolCalls key={index} calls={part.calls} />))}
        </div>
      </ShowMore>
      {time === null ? null : <time className="prompt-time" dateTime={turn.at ?? undefined}>{time}</time>}
    </article>
  );
}

/** A "user" message the tool wrote itself (an interruption, a compacted session's summary): kept, muted, not counted. */
function RequestTurn({ turn }: { readonly turn: Turn }) {
  const text = turnText(turn);
  return (
    <article className="prompt-turn prompt-turn--request" data-role="request">
      <p className="prompt-request-label">{PROMPTS_TEXT.request}</p>
      <ShowMore isLong={isLongText(text)} className="prompt-request">
        <p className="prompt-plain">{text}</p>
      </ShowMore>
    </article>
  );
}

/** One step of the conversation; long ones cut after a few lines until "Show more". */
export function PromptTurn({ turn }: { readonly turn: Turn }) {
  if (turn.role === "user") return <UserTurn turn={turn} />;
  return turn.role === "request" ? <RequestTurn turn={turn} /> : <AssistantTurn turn={turn} />;
}
