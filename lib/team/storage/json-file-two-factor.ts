/** The two-factor parts of the local team file (json-file.ts): apps, recovery codes, half done logins, and pending login email changes. */
import type { EmailChangeStore, EmailCodeStore, LoginChallengeStore, TwoFactorStore } from "../store.ts";
import type { FileAccess, TeamFile } from "./json-file.ts";

type Codes = TeamFile["recoveryCodes"];

const codesOf = (memberId: string, codeHashes: readonly string[]): Codes => codeHashes.map((codeHash) => ({ codeHash, memberId, usedAt: null }));
const withoutCodesOf = (file: TeamFile, memberId: string): Codes => file.recoveryCodes.filter((code) => code.memberId !== memberId);

export function jsonTwoFactor({ read, modify, replace }: FileAccess): TwoFactorStore {
  return {
    find: async (memberId) => (await read()).twoFactor.find((record) => record.memberId === memberId) ?? null,
    begin: (record) =>
      modify((file) => {
        if (file.twoFactor.some((existing) => existing.memberId === record.memberId && existing.enabledAt !== null)) return { next: file, result: false };
        return { next: { ...file, twoFactor: [...file.twoFactor.filter(({ memberId }) => memberId !== record.memberId), record] }, result: true };
      }),
    enable: (memberId, at, codeHashes) =>
      modify((file) => {
        const pending = file.twoFactor.find((record) => record.memberId === memberId && record.enabledAt === null);
        if (pending === undefined) return { next: file, result: false };
        const enabled = { ...pending, enabledAt: at.toISOString() };
        const twoFactor = file.twoFactor.map((record) => (record === pending ? enabled : record));
        return { next: { ...file, twoFactor, recoveryCodes: [...withoutCodesOf(file, memberId), ...codesOf(memberId, codeHashes)] }, result: true };
      }),
    useStep: (memberId, step) =>
      modify((file) => {
        const record = file.twoFactor.find((candidate) => candidate.memberId === memberId && candidate.enabledAt !== null);
        if (record === undefined || (record.lastStep !== null && record.lastStep >= step)) return { next: file, result: false };
        return { next: { ...file, twoFactor: file.twoFactor.map((candidate) => (candidate === record ? { ...record, lastStep: step } : candidate)) }, result: true };
      }),
    remove: (memberId) => replace((file) => ({ ...file, twoFactor: file.twoFactor.filter((record) => record.memberId !== memberId), recoveryCodes: withoutCodesOf(file, memberId) })),
    listEnabled: async () => (await read()).twoFactor.filter((record) => record.enabledAt !== null).map((record) => record.memberId),
    replaceRecoveryCodes: (memberId, codeHashes) => replace((file) => ({ ...file, recoveryCodes: [...withoutCodesOf(file, memberId), ...codesOf(memberId, codeHashes)] })),
    useRecoveryCode: (memberId, codeHash, at) =>
      modify((file) => {
        const code = file.recoveryCodes.find((candidate) => candidate.memberId === memberId && candidate.codeHash === codeHash && candidate.usedAt === null);
        if (code === undefined) return { next: file, result: false };
        return { next: { ...file, recoveryCodes: file.recoveryCodes.map((candidate) => (candidate === code ? { ...code, usedAt: at.toISOString() } : candidate)) }, result: true };
      }),
    countRecoveryCodes: async (memberId) => (await read()).recoveryCodes.filter((code) => code.memberId === memberId && code.usedAt === null).length,
  };
}

export function jsonChallenges({ read, modify, replace }: FileAccess): LoginChallengeStore {
  const keep = (wanted: (challenge: TeamFile["challenges"][number]) => boolean) => replace((file) => ({ ...file, challenges: file.challenges.filter(wanted) }));
  return {
    insert: (challenge) => replace((file) => ({ ...file, challenges: [...file.challenges, challenge] })),
    find: async (tokenHash) => (await read()).challenges.find((challenge) => challenge.tokenHash === tokenHash) ?? null,
    consume: (tokenHash, now) =>
      modify((file) => {
        const challenge = file.challenges.find((candidate) => candidate.tokenHash === tokenHash);
        const rest = file.challenges.filter((candidate) => candidate.tokenHash !== tokenHash);
        const isLive = challenge !== undefined && new Date(challenge.expiresAt) > now;
        return { next: { ...file, challenges: rest }, result: isLive ? challenge : null };
      }),
    removeAllOf: (memberId) => keep((challenge) => challenge.memberId !== memberId),
    removeExpired: (now) => keep(({ expiresAt }) => new Date(expiresAt) > now),
  };
}

export function jsonEmailChanges({ read, modify, replace }: FileAccess): EmailChangeStore {
  return {
    replace: (change) => replace((file) => ({ ...file, emailChanges: [...file.emailChanges.filter(({ memberId }) => memberId !== change.memberId), change] })),
    find: async (tokenHash) => (await read()).emailChanges.find((change) => change.tokenHash === tokenHash) ?? null,
    consume: (tokenHash, now) =>
      modify((file) => {
        const change = file.emailChanges.find((candidate) => candidate.tokenHash === tokenHash);
        const rest = file.emailChanges.filter((candidate) => candidate.tokenHash !== tokenHash);
        return { next: { ...file, emailChanges: rest }, result: change !== undefined && new Date(change.expiresAt) > now ? change : null };
      }),
    removeAllOf: (memberId) => replace((file) => ({ ...file, emailChanges: file.emailChanges.filter((change) => change.memberId !== memberId) })),
  };
}

export function jsonEmailCodes({ modify, replace }: FileAccess): EmailCodeStore {
  return {
    put: (code) => replace((file) => ({ ...file, emailCodes: [...file.emailCodes.filter(({ memberId }) => memberId !== code.memberId), code] })),
    consume: (memberId, codeHash, now) =>
      modify((file) => {
        const code = file.emailCodes.find((candidate) => candidate.memberId === memberId && candidate.codeHash === codeHash && new Date(candidate.expiresAt) > now);
        if (code === undefined) return { next: file, result: false };
        return { next: { ...file, emailCodes: file.emailCodes.filter((candidate) => candidate !== code) }, result: true };
      }),
    remove: (memberId) => replace((file) => ({ ...file, emailCodes: file.emailCodes.filter((code) => code.memberId !== memberId) })),
  };
}
