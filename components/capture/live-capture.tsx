"use client";

import type { CaptureView } from "../../lib/capture/schema.ts";
import { formatDateAtTime, ZONE_LABEL } from "../../lib/format/dates.ts";
import { DEADLINE_TIME_ZONE } from "../../lib/format/time-zone.ts";
import { ChevronDownIcon, ChevronRightIcon } from "../admin/ui/icons.tsx";
import { useStoredChoice } from "../use-stored-choice.ts";
import { ActivityMap } from "./activity-map.tsx";
import { RecentActivity } from "./recent-activity.tsx";
import { CAPTURE_TEXT } from "./texts.ts";
import { type CaptureState, useCapture } from "./use-capture.ts";
import "./live-capture.css";

const OPEN_STATES = ["open", "closed"] as const;
const startOpen = () => "open" as const;
const startClosed = () => "closed" as const;
const SECONDS_CLOCK = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, hour: "numeric", minute: "2-digit", second: "2-digit" });

interface LiveCaptureProps {
  /** The candidate's review id: the panel reads /r/<id>/capture. */
  readonly reviewId: string;
  /** Where "Capture detail ›" leads (the review's Timeline); null where the panel already is the detail. */
  readonly detailHref: string | null;
  /** A line known on the server that ends the matter (a withdrawn candidate without a submit): shown at once, nothing is asked. */
  readonly finalNote?: string | null;
  /** Folded until opened (a test run's workspace card); a stored choice still wins. */
  readonly isClosedFirst?: boolean;
}

function Footer({ view, detailHref }: { readonly view: CaptureView; readonly detailHref: string | null }) {
  const stamp = view.source === "live" ? CAPTURE_TEXT.updated(`${SECONDS_CLOCK.format(new Date(view.readAt))} ${ZONE_LABEL}`) : CAPTURE_TEXT.asSubmitted(formatDateAtTime(view.readAt));
  return (
    <>
      <p className="cap-source">{view.source === "live" ? CAPTURE_TEXT.liveSource : CAPTURE_TEXT.storedSource}</p>
      <div className="cap-foot">
        {detailHref === null ? <span /> : (
          <a className="cap-detail-link" href={detailHref}>
            {CAPTURE_TEXT.detail}
            <ChevronRightIcon />
          </a>
        )}
        <span className="cap-stamp">{stamp}</span>
      </div>
    </>
  );
}

function Body({ state, detailHref }: { readonly state: Exclude<CaptureState, { kind: "hidden" }>; readonly detailHref: string | null }) {
  if (state.kind === "loading") return <p className="cap-note" role="status">{CAPTURE_TEXT.loading}</p>;
  if (state.kind === "failed") return <p className="cap-note" role="status">{CAPTURE_TEXT.failed}</p>;
  const { answer } = state;
  if (answer.status === "unavailable") return <p className="cap-note" role="status">{answer.message}</p>;
  return (
    <>
      {answer.view.days.length === 0 ? null : <ActivityMap days={answer.view.days} missing={answer.view.missing.map((missing) => missing.stream)} />}
      <RecentActivity view={answer.view} />
      <Footer view={answer.view} detailHref={detailHref} />
    </>
  );
}

/**
 * A collapsible card with
 * the activity map and Recent activity, live from the running workspace every 15 seconds, or as stored
 * after the submit. Only a logged in reviewer sees it: without the login it renders nothing.
 */
export function LiveCapture({ reviewId, detailHref, finalNote = null, isClosedFirst = false }: LiveCaptureProps) {
  const asked = useCapture(finalNote === null ? `/r/${reviewId}/capture` : null);
  const state: CaptureState = finalNote === null ? asked : { kind: "answer", answer: { status: "unavailable", message: finalNote, isFinal: true } };
  const [open, setOpen] = useStoredChoice("live-capture", OPEN_STATES, isClosedFirst ? startClosed : startOpen);
  if (state.kind === "hidden") return null;
  const isOpen = open === "open";
  return (
    <section className="cap" aria-label={CAPTURE_TEXT.title}>
      <button type="button" className="cap-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? "closed" : "open")}>
        <span className="cap-head-title">
          {isOpen ? <ChevronDownIcon /> : <ChevronRightIcon />}
          {CAPTURE_TEXT.title}
        </span>
        <span className="cap-head-sub">{CAPTURE_TEXT.subtitle}</span>
      </button>
      {isOpen ? (
        <div className="cap-body">
          <Body state={state} detailHref={detailHref} />
        </div>
      ) : null}
    </section>
  );
}
