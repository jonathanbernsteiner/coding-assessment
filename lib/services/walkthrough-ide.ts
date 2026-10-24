import { createHash } from "node:crypto";
import type { IdeLookup } from "../../workspace/walkthrough-ide.ts";
import { challengeOf } from "../challenges/registry.ts";
import type { Challenge } from "../challenges/schema.ts";
import { hasStatus } from "../invite/schema.ts";
import { logError } from "../log.ts";
import type { IdeState } from "../walkthrough/ide.ts";
import { attempt, requireInvite, tokenHint } from "./common.ts";
import type { Deps } from "./deps.ts";
import { USER_MESSAGES, WalkthroughClosedError } from "./errors.ts";

/** Hex characters of the token hash the IDE sandbox is tagged with: unique, and no way back to the token. */
const IDE_KEY_LENGTH = 32;

/** The sandbox calls behind the walkthrough IDE. Tests swap in a fake; the app uses workspace/walkthrough-ide.ts. */
export interface IdeGateway {
  find(key: string): Promise<IdeLookup>;
  /** Boots the IDE with the challenge's repo from `tarball` and returns its link once the editor listens. */
  start(key: string, tarball: Buffer, challenge: Challenge): Promise<{ readonly url: string }>;
  /** Stops every IDE of the key; fine when there is none. */
  stop(key: string): Promise<void>;
}

/** What the IDE sandbox of an invite is tagged with: a hash, so the sandbox list never shows the link. */
export function ideKey(token: string): string {
  return createHash("sha256").update(`walkthrough-ide:${token}`).digest("hex").slice(0, IDE_KEY_LENGTH);
}

/**
 * The record page's browser IDE: reuses the invite's running IDE, reports one that is still
 * starting, or starts one from the stored repo tarball. Only while the walkthrough is open.
 * "unavailable" means there is no repo to show (nothing was collected at submit).
 */
export async function openWalkthroughIde(deps: Deps, ides: IdeGateway, token: string): Promise<IdeState> {
  const invite = await requireInvite(deps, token);
  if (!hasStatus(invite, "submitted")) throw new WalkthroughClosedError(USER_MESSAGES.walkthroughNotOpen);
  if (invite.state.walkthrough?.status === "submitted") throw new WalkthroughClosedError(USER_MESSAGES.walkthroughSubmitted);
  const tarballKey = invite.state.submission?.tarball.key;
  if (tarballKey === undefined) return { status: "unavailable" };

  const key = ideKey(token);
  const found = await ides.find(key);
  if (found.kind === "ready") return { status: "ready", url: found.url };
  if (found.kind === "starting") return { status: "starting" };
  const tarball = await deps.artifacts.get(tarballKey);
  if (tarball === null) throw new Error(`Tarball ${tarballKey} is missing`);
  return { status: "ready", url: (await ides.start(key, tarball, challengeOf(invite.challengeId))).url };
}

/** Stops the invite's IDE once the walkthrough is over. Never throws: the IDE stops by itself later anyway. */
export async function closeWalkthroughIde(ides: IdeGateway, token: string): Promise<void> {
  const stopped = await attempt(() => ides.stop(ideKey(token)));
  if (!stopped.ok) logError(`Stop the walkthrough IDE of invite ${tokenHint(token)}`, stopped.error);
}
