"use server";

import type { ShellActor } from "../../lib/admin/sidebar.ts";
import { currentActor } from "../../lib/server/reviewer-session.ts";
import { shellActorOf } from "../../lib/server/shell-actor.ts";

/**
 * The user row as the login stands now. The /r layout does not render again on a click, so after a
 * role change, a new name or display name the row would keep the old one until a reload; the shell asks this after every page change. Null when the login ended.
 */
export async function shellActorAction(): Promise<ShellActor | null> {
  const actor = await currentActor();
  return actor === null ? null : shellActorOf(actor);
}
