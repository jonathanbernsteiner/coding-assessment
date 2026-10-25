/** Settings > Organisation for this request, read once per render: the candidate pages' company, contact and retention. */
import { cache } from "react";
import { loadConfig } from "../config.ts";
import { loadOrganisation, type OrganisationSettings } from "../settings/organisation.ts";
import { createSettingsRepository } from "../settings/store.ts";

export const currentOrganisation = cache(async (): Promise<OrganisationSettings> => loadOrganisation(createSettingsRepository(loadConfig().storage)));
