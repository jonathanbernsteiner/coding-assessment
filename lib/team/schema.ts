/** Team members and what the team store keeps for them, checked with zod wherever it is read back. */
import { z } from "zod";

/** Owner: everything a reviewer can do, plus the Team page (add, change role, reset password, remove). */
export const TEAM_ROLES = ["owner", "reviewer"] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];
export const ROLE_LABELS: Readonly<Record<TeamRole, string>> = { owner: "Owner", reviewer: "Reviewer" };
/** The role picker's choices, Owner first. */
export const ROLE_OPTIONS = TEAM_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }));

export const MAX_MEMBER_NAME_LENGTH = 100;
/** RFC 5321's limit for a whole address. */
export const MAX_EMAIL_LENGTH = 254;

const isoDate = z.iso.datetime();

export const memberIdSchema = z.uuid();
const teamRoleSchema = z.enum(TEAM_ROLES);
/** Stored trimmed and lower case, so one person can never hold two logins. */
const memberEmailSchema = z.string().trim().toLowerCase().max(MAX_EMAIL_LENGTH).pipe(z.email());
const memberNameSchema = z.string().trim().min(1).max(MAX_MEMBER_NAME_LENGTH);

export const teamMemberSchema = z.object({
  id: memberIdSchema,
  email: memberEmailSchema,
  name: memberNameSchema,
  role: teamRoleSchema,
  /** Null until the teammate has used their setup link (lib/team/password.ts holds the format). */
  passwordHash: z.string().min(1).nullable(),
  createdAt: isoDate,
  lastLoginAt: isoDate.nullable(),
  /** What the avatar shows (lib/team/display-name.ts); missing or null: the initials of the name. */
  displayName: z.string().nullish(),
  /** A machine account (the QA bot), set only by `pnpm team:qa-bot`: exempt from the two-factor rule, as it cannot type codes. */
  isMachine: z.boolean().optional(),
});
export type TeamMember = z.infer<typeof teamMemberSchema>;

/** What a member row may change after it is created; a new email must stay unique (MemberExistsError). */
export type MemberChanges = Partial<Pick<TeamMember, "name" | "email" | "role" | "passwordHash" | "lastLoginAt" | "displayName" | "isMachine">>;

/** A login: the cookie holds the token, the store only its SHA-256. */
export const storedSessionSchema = z.object({
  tokenHash: z.string().regex(/^[0-9a-f]{64}$/),
  memberId: memberIdSchema,
  createdAt: isoDate,
  expiresAt: isoDate,
  /** The last request, every few minutes, for the inactivity timeout; missing on older sessions (their start counts). */
  lastSeenAt: isoDate.nullish(),
});
export type StoredSession = z.infer<typeof storedSessionSchema>;

export const LINK_PURPOSES = ["setup", "reset"] as const;
export type LinkPurpose = (typeof LINK_PURPOSES)[number];

/** A one-time link to set a password: the URL holds the token, the store only its SHA-256. */
export const storedLinkSchema = z.object({
  tokenHash: z.string().regex(/^[0-9a-f]{64}$/),
  memberId: memberIdSchema,
  purpose: z.enum(LINK_PURPOSES),
  createdAt: isoDate,
  expiresAt: isoDate,
  usedAt: isoDate.nullable(),
});
export type StoredLink = z.infer<typeof storedLinkSchema>;

const sha256Hex = z.string().regex(/^[0-9a-f]{64}$/);

/** A member's two-factor app (lib/team/two-factor.ts). One per member; none means two-factor is off. */
export const storedTwoFactorSchema = z.object({
  memberId: memberIdSchema,
  /** The TOTP key, sealed with SETTINGS_ENCRYPTION_KEY (lib/settings/secret-box.ts): the database alone cannot make codes. */
  sealedSecret: z.string().min(1),
  /** Null while enrolment waits for the first code from the app. */
  enabledAt: isoDate.nullable(),
  /** The newest 30 second step a code was accepted for, so one code never works twice. */
  lastStep: z.number().int().nonnegative().nullable(),
  createdAt: isoDate,
});
export type StoredTwoFactor = z.infer<typeof storedTwoFactorSchema>;

/** One recovery code, stored as its SHA-256 only; used once. */
export const storedRecoveryCodeSchema = z.object({ codeHash: sha256Hex, memberId: memberIdSchema, usedAt: isoDate.nullable() });

/** A login half done: the password matched, the code from the app is still to come. The cookie holds the token. */
export const storedLoginChallengeSchema = z.object({ tokenHash: sha256Hex, memberId: memberIdSchema, createdAt: isoDate, expiresAt: isoDate });
export type StoredLoginChallenge = z.infer<typeof storedLoginChallengeSchema>;

/** A login email change waiting for the new address to confirm it (lib/team/email-change.ts). The link holds the token. */
export const storedEmailChangeSchema = z.object({ tokenHash: sha256Hex, memberId: memberIdSchema, newEmail: memberEmailSchema, createdAt: isoDate, expiresAt: isoDate });
export type StoredEmailChange = z.infer<typeof storedEmailChangeSchema>;

/** A login code sent by email (lib/team/email-codes.ts): one live code per member, as SHA-256, used once. */
export const storedEmailCodeSchema = z.object({ memberId: memberIdSchema, codeHash: sha256Hex, createdAt: isoDate, expiresAt: isoDate });
export type StoredEmailCode = z.infer<typeof storedEmailCodeSchema>;

/** Who is behind a request: a team member, or the shared REVIEWER_PASSWORD while no owner can log in yet. */
export type Actor =
  | { readonly kind: "member"; readonly member: TeamMember }
  | { readonly kind: "break-glass" };

export function roleOf(actor: Actor): TeamRole {
  return actor.kind === "member" ? actor.member.role : "owner";
}

export const canManageTeam = (actor: Actor): boolean => roleOf(actor) === "owner";

/** Logged in with a password of their own: closes break-glass once an owner has one. */
export const hasPassword = (member: TeamMember): boolean => member.passwordHash !== null;
