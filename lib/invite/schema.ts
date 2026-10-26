import { z } from "zod";
import { DEFAULT_CHALLENGE_ID } from "../challenges/registry.ts";
import { challengeIdSchema, questionSnapshotSchema } from "../challenges/schema.ts";
import { walkthroughSchema } from "../walkthrough/schema.ts";

/** 32 random bytes as hex: the only secret in a candidate link. */
export const INVITE_TOKEN_BYTES = 32;
export const INVITE_TOKEN_PATTERN = /^[0-9a-f]{64}$/;
export const inviteTokenSchema = z.string().regex(INVITE_TOKEN_PATTERN, "Invalid invite token");

export const SUBMIT_REASONS = ["candidate", "time_up"] as const;
export type SubmitReason = (typeof SUBMIT_REASONS)[number];

const MAX_NAME_LENGTH = 200;
const isoDate = z.iso.datetime();

/** How desktop editors reach the sandbox: SSH tunnelled through a WebSocket on a published port. */
const sshAccessSchema = z.object({
  /** wss:// URL of the bridge in the sandbox. Its path is a secret: treat the URL like the workspace link. */
  bridgeUrl: z.url(),
  /** The sandbox's SSH host key ("ssh-ed25519 AAAA..."), written to the client's known_hosts. */
  hostKey: z.string().min(1),
});

const workspaceSchema = z.object({
  sandboxId: z.string().min(1),
  /** Opens VS Code in the browser. Holds the editor's connection token. */
  url: z.url(),
  /** Null when the workspace has no SSH access (older snapshot, or SSH failed to start). Older files lack it. */
  ssh: sshAccessSchema.nullable().default(null),
});
export type WorkspaceRef = z.infer<typeof workspaceSchema>;

const artifactRefSchema = z.object({
  key: z.string().min(1),
  bytes: z.number().int().nonnegative(),
});
export type ArtifactRef = z.infer<typeof artifactRefSchema>;

const submissionSchema = z.object({
  notes: artifactRefSchema.nullable(),
  gitLog: artifactRefSchema,
  tarball: artifactRefSchema,
  /** The AI tools' session files; null when none existed or packing failed. Older files lack it. */
  aiSessions: artifactRefSchema.nullable().default(null),
});
export type Submission = z.infer<typeof submissionSchema>;

const reasonSchema = z.enum(SUBMIT_REASONS);

/** When the clock started: the candidate's first entry into the workspace. Null until then. */
const clockStart = isoDate.nullable();
/** When the current workspace became ready; null when unknown (older files, no workspace). */
const bootedAt = isoDate.nullable().default(null);

/**
 * Where an invite stands. booting, resetting and submitting are claims held while
 * a sandbox call runs; a claim older than OPERATION_STALE_MS counts as failed.
 * The clock (startedAt) starts when the candidate first opens or connects to the workspace, not at boot.
 */
export const REOPEN_KINDS = ["re_record", "missing_video"] as const;
export type ReopenKind = (typeof REOPEN_KINDS)[number];
export const MIN_REOPEN_DAYS = 1;
export const MAX_REOPEN_DAYS = 30;
export const DEFAULT_REOPEN_DAYS = 5;
export const MAX_REOPEN_REASON_LENGTH = 500;

/**
 * The company reopened the video step ("Record the walkthrough again" or "Ask for the missing video"): the record
 * page stays open until `until` (11:59 PM PT), then the video counts as expired (lib/walkthrough/window.ts).
 */
const reopenSchema = z.object({
  kind: z.enum(REOPEN_KINDS),
  until: isoDate,
  reason: z.string().trim().min(1).max(MAX_REOPEN_REASON_LENGTH),
  at: isoDate,
});
export type ReopenWindow = z.infer<typeof reopenSchema>;

/**
 * The questions a walkthrough asks (text and answer seconds), copied from the assessment when the record
 * page first opens: answers, clips and transcripts are kept by question index, so a later reorder or
 * removal in Setup must never relabel them. Null before that, and on invites from an older version,
 * which read the assessment's current questions (lib/walkthrough/questions.ts).
 */
const questionSnapshot = questionSnapshotSchema.nullable().default(null);

/** A walkthrough set aside by "Record the walkthrough again": its takes and answers stay, numbered on from here. */
const archivedWalkthroughSchema = z.object({
  /** 1 for the first recording, 2 for the next, ... */
  version: z.number().int().positive(),
  walkthrough: walkthroughSchema,
  /** The questions that recording asked; null for one archived by an older version. */
  questionSnapshot,
  archivedAt: isoDate,
  reason: z.string().max(MAX_REOPEN_REASON_LENGTH),
});
export type ArchivedWalkthrough = z.infer<typeof archivedWalkthroughSchema>;

const stateSchema = z.discriminatedUnion("status", [
  /** Bulk uploaded and not invited yet (the board's "Awaiting invite" list): no email, the link does not work. */
  z.object({ status: z.literal("uploaded") }),
  z.object({ status: z.literal("invited"), lastError: z.string().nullable() }),
  z.object({ status: z.literal("booting"), since: isoDate }),
  z.object({
    status: z.literal("active"),
    startedAt: clockStart,
    bootedAt,
    workspace: workspaceSchema.nullable(),
    lastError: z.string().nullable(),
  }),
  z.object({
    status: z.literal("resetting"),
    startedAt: clockStart,
    since: isoDate,
    previous: workspaceSchema.nullable(),
  }),
  z.object({
    status: z.literal("submitting"),
    startedAt: clockStart,
    bootedAt,
    since: isoDate,
    reason: reasonSchema,
    workspace: workspaceSchema.nullable(),
  }),
  z.object({
    status: z.literal("submitted"),
    /** Null when the candidate submitted without ever entering the workspace. */
    startedAt: clockStart,
    submittedAt: isoDate,
    reason: reasonSchema,
    submission: submissionSchema.nullable(),
    /** Why nothing could be collected; null when the submission was stored. */
    collectionError: z.string().nullable(),
    /** The video walkthrough after the submit; null until its first take starts. Older files lack it. */
    walkthrough: walkthroughSchema.nullable().default(null),
    /**
     * When the record page first opened: the explore clock runs from here and never starts again, also
     * when the candidate leaves and comes back. Null until then; older files lack it.
     */
    exploreStartedAt: isoDate.nullable().default(null),
    /** The questions this walkthrough asks, set with exploreStartedAt (see questionSnapshot above). */
    questionSnapshot,
    /** The open re-record or missing-video window; null when the company never reopened the video step. */
    reopen: reopenSchema.nullable().default(null),
    /** Earlier recordings set aside by "Record the walkthrough again", oldest first. */
    walkthroughArchive: z.array(archivedWalkthroughSchema).default([]),
  }),
]);

const INVITE_SOURCES = ["email_invite", "upload"] as const;
export const MAX_SECTION_LENGTH = 80;

export const MAX_WITHDRAW_REASON_LENGTH = 500;

/** "Mark as withdrawn": the record stays, the board and the lists hide it, the link stops working. */
const withdrawnSchema = z.object({
  at: isoDate,
  reason: z.string().trim().min(1).max(MAX_WITHDRAW_REASON_LENGTH),
});

const MAX_FEEDBACK_LENGTH = 4_000;

/** "Generate feedback": the strengths and areas of growth drafted once from the report, kept for the next open. */
const feedbackSchema = z.object({
  strengths: z.string().max(MAX_FEEDBACK_LENGTH),
  areasOfGrowth: z.string().max(MAX_FEEDBACK_LENGTH),
  generatedAt: isoDate,
  model: z.string().min(1),
});

export const MAX_EXTENSION_REASON_LENGTH = 500;
export const MIN_EXTENSION_DAYS = 1;
export const MAX_EXTENSION_DAYS = 30;

/** The company's "Extend deadline": a number of extra days with its reason. A new one replaces it. */
const extensionSchema = z.object({
  days: z.number().int().min(MIN_EXTENSION_DAYS).max(MAX_EXTENSION_DAYS),
  reason: z.string().trim().min(1).max(MAX_EXTENSION_REASON_LENGTH),
  at: isoDate,
});
export type DeadlineExtension = z.infer<typeof extensionSchema>;

export const inviteSchema = z.object({
  token: inviteTokenSchema,
  /** Which challenge (challenges/<id>/). Invites stored before there was a choice are library-loans. */
  challengeId: challengeIdSchema.default(DEFAULT_CHALLENGE_ID),
  name: z.string().trim().min(1).max(MAX_NAME_LENGTH),
  email: z.email(),
  createdAt: isoDate,
  deadline: isoDate,
  /** Raised by one on every saved change; saves compare it to detect a concurrent change. */
  version: z.number().int().nonnegative(),
  state: stateSchema,
  /** When the invite email last went out; null when it was never emailed (copied link, pnpm invite). */
  emailedAt: isoDate.nullable().default(null),
  /** The current deadline extension; null when never extended. Older files lack it. */
  extension: extensionSchema.nullable().default(null),
  /** Set by "Remove candidate" (only before the start): a soft delete. The link stops working; the record stays. */
  removedAt: isoDate.nullable().default(null),
  /** A challenge page's "Test runs" run: never on the board or in Submissions, deleted after 24 h. Older files lack it. */
  isTest: z.boolean().default(false),
  /** How the candidate got here: the Invite dialog (or the API), or a bulk upload. Older files lack it. */
  source: z.enum(INVITE_SOURCES).default("email_invite"),
  /** The "Section" named on a bulk upload; null otherwise. */
  section: z.string().trim().max(MAX_SECTION_LENGTH).nullable().default(null),
  /** Set by "Mark as withdrawn"; null while the candidate is on the board. */
  withdrawn: withdrawnSchema.nullable().default(null),
  /**
   * Whether VS Code, Cursor or SSH may connect, as the assessment's Setup said when this invite
   * was made: a later switch applies to new invites only, like the deadline. Older
   * invites lack it and keep the desktop editors they had.
   */
  desktopEditors: z.boolean().default(true),
  /** The last generated candidate feedback; null until "Generate feedback" ran. */
  feedback: feedbackSchema.nullable().default(null),
});

/** Emails are stored trimmed and lower case, so the duplicate check and the dashboard match them exactly. */
export const inviteEmailSchema = z.string().trim().toLowerCase().pipe(z.email());

/** A well formed challenge id; unset means the default. Whether it exists is the catalog's call (lib/challenges/store.ts), since challenges are uploaded in the app. */
const knownChallengeIdSchema = challengeIdSchema.default(DEFAULT_CHALLENGE_ID);

export const newInviteInputSchema = z.object({ name: inviteSchema.shape.name, email: inviteEmailSchema, challengeId: knownChallengeIdSchema });
export type NewInviteInput = z.infer<typeof newInviteInputSchema>;

export type Invite = z.infer<typeof inviteSchema>;
export type InviteState = Invite["state"];
export type InviteStatus = InviteState["status"];
export type InviteIn<S extends InviteStatus> = Omit<Invite, "state"> & {
  readonly state: Extract<InviteState, { status: S }>;
};

export function hasStatus<S extends InviteStatus>(invite: Invite, ...statuses: readonly S[]): invite is InviteIn<S> {
  return (statuses as readonly InviteStatus[]).includes(invite.state.status);
}
