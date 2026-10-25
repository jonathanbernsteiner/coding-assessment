import { notFound } from "next/navigation";
import { createElement, type ReactElement } from "react";
import { WithdrawnScreen } from "../../components/withdrawn-screen.tsx";
import type { Deps } from "../services/deps.ts";
import { appContext, withdrawnInvite } from "./app-context.ts";
import { currentOrganisation } from "./organisation.ts";

/**
 * For a candidate page whose invite did not load: the withdrawn notice when the company withdrew
 * the invitation (with the candidate contact of Settings > Organisation), else the 404.
 */
export async function withdrawnOrNotFound(deps: Pick<Deps, "invites">, rawToken: string): Promise<ReactElement> {
  const withdrawn = await withdrawnInvite(deps, rawToken);
  if (withdrawn === null) notFound();
  return createElement(WithdrawnScreen, { contact: (await currentOrganisation()).contactEmail });
}

export { appContext };
