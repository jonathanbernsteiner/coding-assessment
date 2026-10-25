"use server";

import { z } from "zod";
import { clientAddress, setSessionCookie } from "../../../../lib/server/reviewer-session.ts";
import { TEAM_MESSAGES } from "../../../../lib/team/errors.ts";
import { MAX_PASSWORD_LENGTH } from "../../../../lib/team/policy.ts";
import { qrMatrix, qrPath } from "../../../../lib/team/qr.ts";
import { groupedKey } from "../../../../lib/team/totp.ts";
import { beginEnrolment, confirmEnrolment, disableTwoFactor, renewRecoveryCodes } from "../../../../lib/team/two-factor.ts";
import { type Failure, failure, guardedTeam } from "../guarded.ts";

/** Four white modules around the code, as the QR standard asks. */
const QR_QUIET_ZONE = 4;

export type EnrolmentResult = { readonly ok: true; readonly setupKey: string; readonly qr: { readonly size: number; readonly path: string } } | Failure;
export type CodesResult = { readonly ok: true; readonly recoveryCodes: readonly string[] } | Failure;
export type OffResult = { readonly ok: true } | Failure;

const codeSchema = z.string().trim().regex(/^\d{6}$/);
const passwordSchema = z.string().min(1).max(MAX_PASSWORD_LENGTH);

/** Set up: a new key, as a QR code (drawn on the server, no third party sees the key) and as text. */
export async function beginTwoFactorAction(): Promise<EnrolmentResult> {
  return guardedTeam("Begin two-factor", async (deps, actor) => {
    const { secret, uri } = await beginEnrolment(deps, actor);
    const matrix = qrMatrix(uri);
    return { ok: true, setupKey: groupedKey(secret), qr: { size: matrix.length + QR_QUIET_ZONE * 2, path: qrPath(matrix, QR_QUIET_ZONE) } } as const;
  });
}

/** Turn on: the current password and the first code from the app; answers the recovery codes, once. This login goes on, every other ends. */
export async function confirmTwoFactorAction(rawCode: unknown, rawPassword: unknown): Promise<CodesResult> {
  const password = passwordSchema.safeParse(rawPassword);
  if (!password.success) return failure(TEAM_MESSAGES.wrongPassword);
  const code = codeSchema.safeParse(rawCode);
  if (!code.success) return failure(TEAM_MESSAGES.enrolCode);
  return guardedTeam("Turn two-factor on", async (deps, actor) => {
    const { recoveryCodes, cookie } = await confirmEnrolment(deps, actor, code.data, password.data, await clientAddress());
    await setSessionCookie(cookie);
    return { ok: true, recoveryCodes } as const;
  });
}

export async function renewRecoveryCodesAction(rawPassword: unknown): Promise<CodesResult> {
  const password = passwordSchema.safeParse(rawPassword);
  if (!password.success) return failure(TEAM_MESSAGES.wrongPassword);
  return guardedTeam("New recovery codes", async (deps, actor) => ({ ok: true, recoveryCodes: await renewRecoveryCodes(deps, actor, password.data, await clientAddress()) }) as const);
}

export async function disableTwoFactorAction(rawPassword: unknown): Promise<OffResult> {
  const password = passwordSchema.safeParse(rawPassword);
  if (!password.success) return failure(TEAM_MESSAGES.wrongPassword);
  return guardedTeam("Turn two-factor off", async (deps, actor) => {
    await disableTwoFactor(deps, actor, password.data, await clientAddress());
    return { ok: true } as const;
  });
}
