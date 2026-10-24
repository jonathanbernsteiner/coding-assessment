/** Who may open and change the settings pages, in one place; the settings store for this request. */
import { type SettingsSectionId, settingsPath } from "../admin/settings.ts";
import { loadConfig } from "../config.ts";
import type { SettingsRepository } from "../settings/repository.ts";
import { createSettingsRepository } from "../settings/store.ts";
import { listTeam } from "../team/members.ts";
import { canManageTeam } from "../team/schema.ts";
import { currentActor, requireReviewer } from "./reviewer-session.ts";
import { teamDeps } from "./team-context.ts";

export interface SettingsViewer {
  /** Owners change settings; everyone else on the team sees them. */
  readonly canEdit: boolean;
}

/** For a settings page: the login page first when there is no session. */
export async function requireSettingsPage(section: SettingsSectionId): Promise<SettingsViewer> {
  return { canEdit: canManageTeam(await requireReviewer(settingsPath(section))) };
}

/** For a settings action: signed out, a reviewer (may look, not change), or an owner. */
export async function settingsEditor(): Promise<"signed-out" | "reviewer" | "owner"> {
  const actor = await currentActor();
  if (actor === null) return "signed-out";
  return canManageTeam(actor) ? "owner" : "reviewer";
}

export function settingsRepository(): SettingsRepository {
  return createSettingsRepository(loadConfig().storage);
}

/** Everyone on the team by name and email: who can be chosen for notification emails. */
export async function teamContacts(): Promise<readonly { readonly name: string; readonly email: string }[]> {
  return (await listTeam(teamDeps())).map(({ name, email }) => ({ name, email }));
}
