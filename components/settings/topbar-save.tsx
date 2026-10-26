"use client";

import { TopbarActions } from "../admin/settings/topbar-actions.tsx";
import { Button } from "../admin/ui/button.tsx";
import { type SaveStatus, StatusLine } from "./status-lines.tsx";
import { SETTINGS_TEXT } from "./texts.ts";

interface TopbarSaveProps {
  /** The form it submits (the button sits in the topbar, outside it). */
  readonly formId: string;
  readonly status: SaveStatus;
  readonly isDirty: boolean;
  readonly isPending: boolean;
  /** Nothing to save, or a field is wrong. */
  readonly isDisabled: boolean;
}

/** A settings page's one Save at the right end of the topbar, after "Not saved yet." or what the last save did. */
export function TopbarSave({ formId, status, isDirty, isPending, isDisabled }: TopbarSaveProps) {
  return (
    <TopbarActions>
      {status === null && isDirty ? <span className="settings-unsaved">{SETTINGS_TEXT.unsaved}</span> : <StatusLine status={status} />}
      <Button type="submit" form={formId} variant="primary" size="sm" isBusy={isPending} disabled={isDisabled}>{isPending ? SETTINGS_TEXT.saving : SETTINGS_TEXT.save}</Button>
    </TopbarActions>
  );
}
