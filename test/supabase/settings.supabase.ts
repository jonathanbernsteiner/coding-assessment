/** Company settings in a real Postgres table: missing until saved, replaced whole, only known keys. */
import { inject } from "vitest";
import { describe, expect, it } from "vitest";
import { DEFAULT_EMAIL_SETTINGS, loadEmailSettings, saveEmailSettings } from "../../lib/mail/email-settings.ts";
import type { SettingsKey } from "../../lib/settings/repository.ts";
import { createSupabaseSettingsRepository } from "../../lib/settings/supabase-repository.ts";
import { createServiceClient } from "../../lib/storage/supabase/client.ts";
import { supabaseCredentials, withDatabase } from "./database.ts";

function testSettings() {
  const options = { ...supabaseCredentials(), tablePrefix: inject("supabaseTest").tablePrefix };
  return createSupabaseSettingsRepository(createServiceClient(options), options);
}

describe("Supabase settings", () => {
  it("reads null until saved, then the last saved document", async () => {
    const settings = testSettings();
    expect(await settings.read("organisation")).toBeNull();
    await settings.write("organisation", { companyName: "Acme" });
    await settings.write("organisation", { companyName: "Coding Assessment" });
    expect(await settings.read("organisation")).toEqual({ companyName: "Coding Assessment" });
  });

  it("keeps the owner's email settings and falls back to the defaults for a broken row", async () => {
    const settings = testSettings();
    const custom = { ...DEFAULT_EMAIL_SETTINGS, senderName: "Coding Assessment Hiring", templates: { ...DEFAULT_EMAIL_SETTINGS.templates, invitation: { subject: "{{firstName}}, your invite", body: "Hi\n\n{{link}}" } } };
    await saveEmailSettings(settings, custom);
    expect(await loadEmailSettings(settings)).toEqual(custom);
    await settings.write("email", { body: "no link" });
    expect(await loadEmailSettings(settings)).toEqual(DEFAULT_EMAIL_SETTINGS);
  });

  it("refuses keys the app does not have, before and inside the database", async () => {
    await expect(testSettings().read("other" as SettingsKey)).rejects.toThrow();
    const table = `${inject("supabaseTest").tablePrefix}settings`;
    await withDatabase(async (sql) => {
      await expect(sql.unsafe(`insert into public.${table} (key, data) values ('Bad Key', '{}'::jsonb)`)).rejects.toThrow(/check constraint/);
    });
  });
});
