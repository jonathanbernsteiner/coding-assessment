/**
 * One Stores instance per request and actor, shared by the layout, the page and every loader it
 * calls, with the reads memoised (lib/storage/read-memo.ts). Inside a server action or a route
 * handler React's cache has no request to live in and each call gets a fresh instance, which is
 * just what a write wants.
 */
import { cache } from "react";
import { loadConfig } from "../config.ts";
import type { Actor } from "../history/actor.ts";
import { createReadMemo, withReadMemo } from "../storage/read-memo.ts";
import { createStores, type Stores } from "../storage/stores.ts";

/** One memory for the whole request: an action's write (actor instance) clears what the page's instance (no actor) read. */
const requestMemo = cache(createReadMemo);

const sharedStores = cache((actorId: string | null, actorName: string | null): Stores => {
  const actor = actorId === null || actorName === null ? null : { id: actorId, name: actorName };
  return withReadMemo(createStores(loadConfig().storage, actor), requestMemo());
});

/** The request's stores; changes made through them are logged to the candidate history as done by `actor`. */
export function requestStores(actor: Actor | null = null): Stores {
  return sharedStores(actor?.id ?? null, actor?.name ?? null);
}
