import { notFound } from "next/navigation";
import { createElement, type ReactElement } from "react";
import { WithdrawnScreen } from "../../components/withdrawn-screen.tsx";
import { loadEmailSettings } from "../mail/email-settings.ts";
import type { Deps } from "../services/deps.ts";
import { appContext, withdrawnInvite } from "./app-context.ts";
import { settingsRepository } from "./settings-access.ts";

/**
 * For a candidate page whose invite did not load: the withdrawn notice when the company withdrew
 * the invitation (with the reply-to address of the invitation emails), else the 404.
 */
export async function withdrawnOrNotFound(deps: Pick<Deps, "invites">, rawToken: string): Promise<ReactElement> {
  const withdrawn = await withdrawnInvite(deps, rawToken);
  if (withdrawn === null) notFound();
  const settings = await loadEmailSettings(settingsRepository());
  return createElement(WithdrawnScreen, { replyTo: settings.replyTo === "" ? null : settings.replyTo });
}

export { appContext };
