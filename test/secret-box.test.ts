/** Sealed secrets: AES-256-GCM under SETTINGS_ENCRYPTION_KEY, bound to a purpose. */
import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { openSecret, sealSecret, secretKeySetup, SecretUnreadableError, SETTINGS_KEY_ENV } from "../lib/settings/secret-box.ts";

const PURPOSE = "test.secret";

describe("sealed secrets", () => {
  it("open with the same key and purpose only, and never hold the plain text", () => {
    const key = randomBytes(32);
    const sealed = sealSecret("https://hooks.slack.com/services/T/B/secret", key, PURPOSE);
    expect(sealed).not.toContain("secret");
    expect(sealed).not.toBe(sealSecret("https://hooks.slack.com/services/T/B/secret", key, PURPOSE));
    expect(openSecret(sealed, key, PURPOSE)).toBe("https://hooks.slack.com/services/T/B/secret");
    expect(() => openSecret(sealed, randomBytes(32), PURPOSE)).toThrow(SecretUnreadableError);
    expect(() => openSecret(sealed, key, "other.purpose")).toThrow(SecretUnreadableError);
    const [version, iv, , data] = sealed.split(".");
    expect(() => openSecret([version, iv, randomBytes(16).toString("base64url"), data].join("."), key, PURPOSE)).toThrow(SecretUnreadableError);
    expect(() => openSecret("plain text", key, PURPOSE)).toThrow(SecretUnreadableError);
  });

  it("take SETTINGS_ENCRYPTION_KEY as 32 bytes of base64 and never echo it", () => {
    const good = randomBytes(32).toString("base64");
    expect(secretKeySetup({ [SETTINGS_KEY_ENV]: good })).toMatchObject({ isReady: true });
    expect(secretKeySetup({})).toEqual({ isReady: false, problem: `${SETTINGS_KEY_ENV} not set` });
    const short = secretKeySetup({ [SETTINGS_KEY_ENV]: "c2hvcnQ=" });
    expect(short.isReady).toBe(false);
    expect(JSON.stringify(short)).not.toContain("c2hvcnQ=");
  });
});
