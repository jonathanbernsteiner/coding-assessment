/** What every settings action shares: the session check, user-safe errors, logging the rest. Used by the settings server actions. */
import { refresh } from "next/cache";
import { logError } from "../log.ts";
import { SettingsInputError } from "../settings/errors.ts";
import { canEditSettings } from "./settings-access.ts";

export const SETTINGS_ACTION_MESSAGES = {
  loggedOut: "Your reviewer session ended. Reload the page and log in again.",
  unexpected: "Something went wrong on our side. Please try again.",
} as const;

export type SettingsFailure = { readonly ok: false; readonly message: string };

const failure = (message: string): SettingsFailure => ({ ok: false, message });

/** Runs one settings change for a signed in reviewer; a SettingsInputError's text is shown, anything else logged. */
export async function guardedSettings<T>(label: string, work: () => Promise<T>): Promise<T | SettingsFailure> {
  if (!(await canEditSettings())) return failure(SETTINGS_ACTION_MESSAGES.loggedOut);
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
