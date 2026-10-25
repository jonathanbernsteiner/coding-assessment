/** Team members and what the team store keeps for them, checked with zod wherever it is read back. */
import { z } from "zod";

/** owner: everything a reviewer can do, plus the Team page (add, change role, reset password, remove). */
export const TEAM_ROLES = ["owner", "reviewer"] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];
export const ROLE_LABELS: Readonly<Record<TeamRole, string>> = { owner: "Owner", reviewer: "Reviewer" };

export const MAX_MEMBER_NAME_LENGTH = 100;
/** RFC 5321's limit for a whole address. */
export const MAX_EMAIL_LENGTH = 254;

const isoDate = z.iso.datetime();

export const memberIdSchema = z.uuid();
export const teamRoleSchema = z.enum(TEAM_ROLES);
/** Stored trimmed and lower case, so one person can never hold two logins. */
export const memberEmailSchema = z.string().trim().toLowerCase().max(MAX_EMAIL_LENGTH).pipe(z.email());
export const memberNameSchema = z.string().trim().min(1).max(MAX_MEMBER_NAME_LENGTH);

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
});
export type TeamMember = z.infer<typeof teamMemberSchema>;

/** What a member row may change after it is created; a new email must stay unique (MemberExistsError). */
export type MemberChanges = Partial<Pick<TeamMember, "name" | "email" | "role" | "passwordHash" | "lastLoginAt" | "displayName">>;

/** A login: the cookie holds the token, the store only its SHA-256. */
export const storedSessionSchema = z.object({
  tokenHash: z.string().regex(/^[0-9a-f]{64}$/),
  memberId: memberIdSchema,
  createdAt: isoDate,
  expiresAt: isoDate,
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

/** Who is behind a request: a team member, or the shared REVIEWER_PASSWORD while no owner can log in yet. */
export type Actor =
  | { readonly kind: "member"; readonly member: TeamMember }
  | { readonly kind: "break-glass" };

/** Break-glass stands in for the missing owner, so it may set the team up. */
export function roleOf(actor: Actor): TeamRole {
  return actor.kind === "member" ? actor.member.role : "owner";
}

export const canManageTeam = (actor: Actor): boolean => roleOf(actor) === "owner";

/** Logged in with a password of their own: closes break-glass once an owner has one. */
export const hasPassword = (member: TeamMember): boolean => member.passwordHash !== null;
