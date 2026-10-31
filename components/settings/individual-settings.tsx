"use client";

import { useState } from "react";
import { ChangePasswordDialog } from "./change-password-dialog.tsx";
import { ProfileCard, type ProfileValues } from "./profile-card.tsx";
import { SecurityCard } from "./security-card.tsx";
import { TwoFactorDialog, type TwoFactorView } from "./two-factor-dialog.tsx";
import { type SaveStatus, StatusLine } from "./status-lines.tsx";
import { SETTINGS_TEXT } from "./texts.ts";

interface IndividualSettingsProps {
  readonly profile: ProfileValues;
  /** The shared password: nothing to edit, no password to change. */
  readonly isBreakGlass: boolean;
  /** Null for the shared login. */
  readonly twoFactor: TwoFactorView | null;
  readonly onLogOut: () => Promise<void>;
}

const TEXT = SETTINGS_TEXT.individual;

/** Settings > Individual: h1 "Individual", the Profile card and the Security card side by side. */
export function IndividualSettings({ profile, isBreakGlass, twoFactor, onLogOut }: IndividualSettingsProps) {
  const [isChangingPassword, setChangingPassword] = useState(false);
  const [isTwoFactorOpen, setTwoFactorOpen] = useState(false);
  // A new password or two-factor cancels a waiting email change (lib/team/two-factor.ts endLogins):
  // a fresh Profile drops its "Check <new email>" line.
  const [profileKey, setProfileKey] = useState(0);
  const twoFactorChanged = (message: string) => {
    setTwoFactorOpen(false);
    setProfileKey((key) => key + 1);
    setStatus({ isOk: true, message });
  };
  const [status, setStatus] = useState<SaveStatus>(null);
  const changed = () => {
    setChangingPassword(false);
    setProfileKey((key) => key + 1);
    setStatus({ isOk: true, message: TEXT.passwordSaved });
  };
  return (
    <div className="settings-individual">
      <h1 className="dx-settings-title">{TEXT.title}</h1>
      <StatusLine status={status} />
      <div className="settings-grid">
        <ProfileCard key={profileKey} profile={profile} isLocked={isBreakGlass} />
        <SecurityCard isLocked={isBreakGlass} twoFactor={twoFactor} onChangePassword={() => setChangingPassword(true)} onTwoFactor={() => setTwoFactorOpen(true)} onLogOut={onLogOut} />
      </div>
      {isChangingPassword ? <ChangePasswordDialog onDone={changed} onClose={() => setChangingPassword(false)} /> : null}
      {isTwoFactorOpen && twoFactor !== null ? <TwoFactorDialog status={twoFactor} onChanged={twoFactorChanged} onClose={() => setTwoFactorOpen(false)} /> : null}
    </div>
  );
}
