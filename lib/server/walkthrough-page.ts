import { notFound, redirect } from "next/navigation";
import { candidatePath } from "../assessment.ts";
import type { Challenge } from "../challenges/schema.ts";
import type { AppConfig } from "../config.ts";
import { hasStatus, type InviteIn } from "../invite/schema.ts";
import type { Deps } from "../services/deps.ts";
import { appContext, loadInviteForPage } from "./app-context.ts";

export interface WalkthroughPageContext {
  readonly invite: InviteIn<"submitted">;
  /** The invite's challenge as stored. */
  readonly challenge: Challenge;
  readonly deps: Deps;
  readonly config: AppConfig;
}

/** The invite behind a walkthrough page. Unknown links 404; an invite not submitted yet goes back to its start page. */
export async function loadWalkthroughPage(rawToken: string): Promise<WalkthroughPageContext> {
  const { deps, config } = appContext();
  const invite = await loadInviteForPage(deps, rawToken);
  if (invite === null) notFound();
  if (!hasStatus(invite, "submitted")) redirect(candidatePath(invite.token));
  return { invite, challenge: await deps.challenges.get(invite.challengeId), deps, config };
}
