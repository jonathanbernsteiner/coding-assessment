"use server";

import { z } from "zod";
import { settingsRepository } from "../../../../lib/server/settings-access.ts";
import { guardedSettings } from "../../../../lib/server/settings-action.ts";
import { type OrganisationField, type OrganisationSettings, organisationSchema, saveOrganisation } from "../../../../lib/settings/organisation.ts";

const FIX_FIELDS = "Fix the marked fields, then save.";

export type SaveOrganisationResult =
  | { readonly ok: true; readonly settings: OrganisationSettings }
  | { readonly ok: false; readonly message: string; readonly problems?: Readonly<Partial<Record<OrganisationField, readonly string[]>>> };

/** Save on Settings > Organisation: checked again here, then used by the candidate pages, the emails and the retention job. Owners only. */
export async function saveOrganisationAction(input: unknown): Promise<SaveOrganisationResult> {
  const parsed = organisationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: FIX_FIELDS, problems: z.flattenError(parsed.error).fieldErrors };
  return guardedSettings("Save the organisation settings", async () => ({ ok: true, settings: await saveOrganisation(settingsRepository(), parsed.data) }) as const);
}
