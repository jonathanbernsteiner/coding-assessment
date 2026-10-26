/**
 * The read before a partial save (one email template, the Slack webhook): a save builds the new
 * document from the stored one, so it must never build on defaults that stand in for what could not
 * be read. Pages and senders read leniently; saves read through here.
 */
import { logError } from "../log.ts";
import { SettingsInputError } from "./errors.ts";
import type { SettingsKey, SettingsRepository } from "./repository.ts";
import { SETTINGS_READ_MESSAGES } from "./texts.ts";

/**
 * The stored document parsed by `parse`, or `fallback` when it was never saved. An unreadable store or a
 * document `parse` refuses (null) is logged and refused with a sentence the page shows; nothing is written.
 */
export async function readForSave<T>(settings: SettingsRepository, key: SettingsKey, parse: (stored: unknown) => T | null, fallback: T): Promise<T> {
  let stored: unknown;
  try {
    stored = await settings.read(key);
  } catch (error: unknown) {
    logError(`Read the ${key} settings before a save; the save was refused`, error);
    throw new SettingsInputError(SETTINGS_READ_MESSAGES.refusedSave);
  }
  if (stored === null) return fallback;
  const parsed = parse(stored);
  if (parsed !== null) return parsed;
  logError(`Stored ${key} settings are invalid; the save was refused`, stored);
  throw new SettingsInputError(SETTINGS_READ_MESSAGES.refusedSave);
}
