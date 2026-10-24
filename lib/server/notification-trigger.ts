import { after } from "next/server";
import { DEFAULT_APP_BASE_URL, loadConfig } from "../config.ts";
import { logError } from "../log.ts";
import { createResendMailer } from "../mail/resend.ts";
import { mailSetup } from "../mail/setup.ts";
import { dispatchTeamEvent, type NotifyDeps } from "../notifications/dispatch.ts";
import type { TeamTrigger } from "../notifications/events.ts";
import { teamEventOf } from "../notifications/team-event.ts";
import { tokenHint } from "../services/common.ts";
import { secretKeySetup } from "../settings/secret-box.ts";
import { createSettingsRepository } from "../settings/store.ts";
import { createStores } from "../storage/stores.ts";
import { requestOrigin } from "./request-origin.ts";
import { teamContacts } from "./settings-access.ts";

/** The channels as this server is set up: the settings store, Resend once configured, the sealing key. */
export function notifyDeps(): NotifyDeps {
  const config = loadConfig();
  const mail = mailSetup();
  const key = secretKeySetup();
  return {
    settings: createSettingsRepository(config.storage),
    mailer: mail.isReady ? createResendMailer({ apiKey: mail.apiKey, from: mail.from }) : null,
    secretKey: key.isReady ? key.key : null,
    fetch,
    teamEmails: async () => (await teamContacts()).map((contact) => contact.email),
  };
}

/** The origin of this request (Production, a Preview, localhost) for the review link; APP_BASE_URL when unknown. */
async function originNow(): Promise<string> {
  try {
    return await requestOrigin(loadConfig().appBaseUrl);
  } catch {
    // Outside a request (or a broken config): the default origin still makes a readable link.
    return new URL(DEFAULT_APP_BASE_URL).origin;
  }
}

const label = (trigger: TeamTrigger) => `Team notice (${trigger.kind}) for invite ${tokenHint(trigger.invite.token)}`;

/**
 * The services' `notify` (lib/services/deps.ts): tells the team once the response has gone out,
 * so neither the candidate's submit nor the walkthrough waits for email or Slack.
 */
export function notifyTeamAfterResponse(trigger: TeamTrigger): void {
  const at = new Date();
  const origin = originNow();
  try {
    after(async () => {
      try {
        const challenge = await createStores(loadConfig().storage).challenges.get(trigger.invite.challengeId);
        await dispatchTeamEvent(notifyDeps(), teamEventOf(trigger, challenge, await origin, at));
      } catch (error: unknown) {
        logError(label(trigger), error);
      }
    });
  } catch (error: unknown) {
    logError(`Schedule ${label(trigger)}`, error);
  }
}
