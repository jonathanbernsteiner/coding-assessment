/** What every settings action shares: the session check, user-safe errors, logging the rest. Used by the settings server actions. */
import { refresh } from "next/cache";
import { logError } from "../log.ts";
import { SettingsInputError } from "../settings/errors.ts";
import { settingsEditor } from "./settings-access.ts";

export const SETTINGS_ACTION_MESSAGES = {
  loggedOut: "Your reviewer session ended. Reload the page and log in again.",
  ownersOnly: "Only owners can change settings.",
  unexpected: "Something went wrong on our side. Please try again.",
} as const;

export type SettingsFailure = { readonly ok: false; readonly message: string };

const failure = (message: string): SettingsFailure => ({ ok: false, message });

/** Runs one settings change for an owner; a SettingsInputError's text is shown, anything else logged. */
export async function guardedSettings<T>(label: string, work: () => Promise<T>): Promise<T | SettingsFailure> {
  const editor = await settingsEditor();
  if (editor === "signed-out") return failure(SETTINGS_ACTION_MESSAGES.loggedOut);
  if (editor === "reviewer") return failure(SETTINGS_ACTION_MESSAGES.ownersOnly);
  try {
    const result = await work();
    refresh();
    return result;
  } catch (error: unknown) {
    if (error instanceof SettingsInputError) return failure(error.message);
    logError(`${label} action`, error);
    return failure(SETTINGS_ACTION_MESSAGES.unexpected);
  }
}
