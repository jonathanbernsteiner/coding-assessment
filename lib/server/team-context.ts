import { cache } from "react";
import { loadConfig, type StorageConfig } from "../config.ts";
import { secretKeySetup } from "../settings/secret-box.ts";
import { createSettingsRepository } from "../settings/store.ts";
import type { TeamDeps } from "../team/deps.ts";
import { DEFAULT_SCRYPT_PARAMS } from "../team/password.ts";
import { withMemberListOnce } from "../team/storage/member-list-once.ts";
import { createTeamStore } from "../team/storage/stores.ts";
import { settingsTwoFactorRule, type TwoFactorRule } from "../team/two-factor-rule.ts";
import type { SecurityNotifier } from "../team/security-notice.ts";
import { readyMailer } from "../mail/create-mailer.ts";
import { loadEmailSettings } from "../mail/email-settings.ts";
import { mailSetup } from "../mail/setup.ts";

/**
 * The rule is read on every login check, so this server instance keeps it for 30 seconds (a read still
 * on its way is shared). Turning it on logs the teammates without two-factor out at once anyway; turning
 * it off takes up to that long.
 */
const RULE_CACHE_MS = 30_000;
let ruleCache: { readonly store: string; readonly value: Promise<boolean>; readonly at: number } | null = null;

const storeKey = (storage: StorageConfig) => (storage.backend === "local" ? `local:${storage.dataDir}` : `supabase:${storage.url}`);

function cachedRule(storage: StorageConfig): TwoFactorRule {
  const stored = settingsTwoFactorRule(createSettingsRepository(storage));
  const key = storeKey(storage);
  return {
    read() {
      const now = Date.now();
      if (ruleCache !== null && ruleCache.store === key && now - ruleCache.at < RULE_CACHE_MS) return ruleCache.value;
      // Never rejects: an unreadable rule counts as on (lib/team/two-factor-rule.ts).
      const value = stored.read();
      ruleCache = { store: key, value, at: now };
      return value;
    },
    async write(isRequired) {
      await stored.write(isRequired);
      ruleCache = { store: key, value: Promise.resolve(isRequired), at: Date.now() };
    },
  };
}

/** The security notices go out through the app's mailer while sending is on (lib/team/security-notice.ts). */
function mailNotifier(storage: StorageConfig): SecurityNotifier | undefined {
  const mail = mailSetup();
  if (!mail.isReady) return undefined;
  const mailer = readyMailer(mail);
  const settings = () => loadEmailSettings(createSettingsRepository(storage));
  return {
    look: settings,
    send: async (message) => {
      const { replyTo, senderName } = await settings();
      await mailer.send({ ...message, replyTo, fromName: senderName });
    },
  };
}

/**
 * Wires the team store for one request. Cheap: nothing connects yet. One instance per render (React
 * cache, as lib/server/request-stores.ts), so the login check and every loader share it; a server
 * action or a route handler has no render to share and gets a fresh instance per call.
 */
export const teamDeps = cache((): TeamDeps => {
  const config = loadConfig();
  const key = secretKeySetup();
  return {
    store: withMemberListOnce(createTeamStore(config.storage)),
    now: () => new Date(),
    breakGlassPassword: config.reviewerPassword,
    passwordParams: DEFAULT_SCRYPT_PARAMS,
    rule: cachedRule(config.storage),
    notifier: mailNotifier(config.storage),
    ...(key.isReady ? { secretKey: key.key } : {}),
  };
});
