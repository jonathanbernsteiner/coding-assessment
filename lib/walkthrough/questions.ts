/**
 * The questions an invite's walkthrough asks or asked. Answers, clips and transcripts are kept by
 * question index, so the record page, the review page, the Video tab and the transcription all label
 * them with these, never with the assessment's current list, which Setup may reorder. Pure.
 */
import type { Challenge, ChallengeQuestion } from "../challenges/schema.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";

/** The invite's copy once its record page opened; the assessment's current questions before that, and for invites from an older version. */
export function questionsOf(invite: Invite, challenge: Pick<Challenge, "questions">): readonly ChallengeQuestion[] {
  return hasStatus(invite, "submitted") && invite.state.questionSnapshot !== null ? invite.state.questionSnapshot : challenge.questions;
}

/** The challenge with the invite's questions in place of its current ones: for the walkthrough pages, whose clocks come from the questions. */
export function withInviteQuestions(invite: Invite, challenge: Challenge): Challenge {
  return { ...challenge, questions: [...questionsOf(invite, challenge)] };
}
