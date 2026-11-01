"use client";

import { useRef } from "react";
import { Card } from "../admin/ui/card.tsx";
import { Chip } from "../admin/ui/chip.tsx";
import { LockIcon, LogOutIcon, SettingsIcon } from "../admin/ui/icons.tsx";
import { TWO_FACTOR_TEXT } from "../team/security-texts.ts";
import { SETTINGS_TEXT } from "./texts.ts";
import type { TwoFactorView } from "./two-factor-dialog.tsx";

interface SecurityCardProps {
  /** The shared login has no password of its own to change. */
  readonly isLocked: boolean;
  /** Null for the shared login. */
  readonly twoFactor: TwoFactorView | null;
  readonly onChangePassword: () => void;
  readonly onTwoFactor: () => void;
  readonly onLogOut: () => Promise<void>;
}

const TEXT = SETTINGS_TEXT.individual;

/** Why a row cannot be used, as its title; undefined when it can. */
function twoFactorBlock(isLocked: boolean, twoFactor: TwoFactorView | null): string | undefined {
  if (isLocked || twoFactor === null) return TEXT.sharedLogin;
  return !twoFactor.isOn && !twoFactor.isAvailable ? TWO_FACTOR_TEXT.unavailable : undefined;
}

/**
 * The Security card: full width rows Change password, Two-factor
 * authentication (On or Off at the right) and Log out. A row that cannot be used says why under the rows,
 * not only on hover.
 */
export function SecurityCard({ isLocked, twoFactor, onChangePassword, onTwoFactor, onLogOut }: SecurityCardProps) {
  const logOutForm = useRef<HTMLFormElement>(null);
  const twoFactorBlocked = twoFactorBlock(isLocked, twoFactor);
  return (
    <Card title={TEXT.security} label={TEXT.security}>
      <div className="security-rows">
        <button type="button" className="security-row" onClick={onChangePassword} disabled={isLocked} title={isLocked ? TEXT.sharedLogin : undefined}>
          <SettingsIcon />
          {TEXT.changePassword}
        </button>
        <button type="button" className="security-row" onClick={onTwoFactor} disabled={twoFactorBlocked !== undefined} title={twoFactorBlocked}>
          <LockIcon />
          {TWO_FACTOR_TEXT.row}
          {twoFactor === null ? null : <Chip tone={twoFactor.isOn ? "good" : "neutral"}>{twoFactor.isOn ? TWO_FACTOR_TEXT.on : TWO_FACTOR_TEXT.off}</Chip>}
        </button>
        <button type="button" className="security-row" onClick={() => logOutForm.current?.requestSubmit()}>
          <LogOutIcon />
          {TEXT.logOut}
        </button>
      </div>
      {twoFactorBlocked === undefined ? null : <p className="security-note">{twoFactorBlocked}</p>}
      <form ref={logOutForm} action={onLogOut} className="admin-logout-form" />
    </Card>
  );
}
