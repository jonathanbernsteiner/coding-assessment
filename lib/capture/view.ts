/** Puts one Live activity view together from its four streams, live or stored. Pure. */
import { activityDays, rowCounts } from "./aggregate.ts";
import { activityPoints, type CaptureInputs, captureRows } from "./events.ts";
import { CAPTURE_STREAMS, type CaptureSource, type CaptureView, MAX_SENT_EVENTS, type MissingStream, type Stream } from "./schema.ts";

function missingOf(inputs: CaptureInputs): readonly MissingStream[] {
  const streams: Readonly<Record<(typeof CAPTURE_STREAMS)[number], Stream<unknown>>> = { commits: inputs.commits, prompts: inputs.prompts, commands: inputs.commands, edits: inputs.edits };
  return CAPTURE_STREAMS.flatMap((stream) => {
    const read = streams[stream];
    return "missing" in read ? [{ stream, reason: read.missing }] : [];
  });
}

export function buildCaptureView(inputs: CaptureInputs, source: CaptureSource, readAt: Date): CaptureView {
  const rows = captureRows(inputs);
  return {
    source,
    readAt: readAt.toISOString(),
    days: activityDays(activityPoints(inputs)),
    events: rows.slice(0, MAX_SENT_EVENTS),
    counts: rowCounts(rows),
    missing: missingOf(inputs),
  };
}
