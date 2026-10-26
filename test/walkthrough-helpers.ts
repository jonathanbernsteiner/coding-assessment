import { hasStatus } from "../lib/invite/schema.ts";
import type { Deps } from "../lib/services/deps.ts";
import { applyEvent, progressOf } from "../lib/walkthrough/progress.ts";
import { QUESTION_COUNT } from "./challenge.ts";
import type { Walkthrough, WalkthroughEvent, WalkthroughProgress } from "../lib/walkthrough/schema.ts";
import type { RunEvent } from "../lib/walkthrough/sequence.ts";
import type { WalkthroughTiming } from "../lib/walkthrough/timing.ts";
import { START } from "./helpers.ts";

/** Short, distinct clocks so offsets in assertions are easy to read. */
export const TIMING: WalkthroughTiming = {
  breatherMs: 1_000,
  exploreMs: 2_000,
  readMs: 20,
  answerMs: [120, 60, 240, 240, 240, 240, 240],
};

export const MIME_TYPES = { screen: "video/webm;codecs=vp9,opus", camera: "video/webm;codecs=vp9" } as const;
export const TAKE_IDS = [
  "00000000-0000-4000-8000-000000000001",
  "00000000-0000-4000-8000-000000000002",
  "00000000-0000-4000-8000-000000000003",
] as const;

export function startTakeEvent(takeIndex: number): WalkthroughEvent {
  return { type: "start_take", clientId: TAKE_IDS[takeIndex] ?? TAKE_IDS[0], mimeTypes: MIME_TYPES };
}

/** Applies events like the server would and fails loudly on a rejected one. */
export function applyAll(start: Walkthrough | null, events: readonly WalkthroughEvent[], now: Date = START): Walkthrough {
  return events.reduce<Walkthrough | null>((walkthrough, event) => {
    const result = applyEvent(walkthrough, event, now, QUESTION_COUNT);
    if (!result.ok) throw new Error(`Rejected ${event.type}: ${result.reason}`);
    return result.walkthrough;
  }, start) as Walkthrough;
}

export function inTake(take: number, events: readonly RunEvent[]): WalkthroughEvent[] {
  return events.map((event) => ({ ...event, take }));
}

/** Where the stored walkthrough stands, as the record page reads it; null before the submit. */
export async function storedProgress(deps: Pick<Deps, "invites">, token: string): Promise<WalkthroughProgress | null> {
  const invite = await deps.invites.findByToken(token);
  return invite !== null && hasStatus(invite, "submitted") ? progressOf(invite.state.walkthrough) : null;
}
