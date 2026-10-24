"use client";

import { useEffect } from "react";
import { postExploreStart } from "../../lib/walkthrough/client/api.ts";
import { createSendQueue } from "../../lib/walkthrough/client/send-queue.ts";

/**
 * Starts the explore clock on the server as the record page opens, retrying through network
 * trouble. Nothing on this page waits for it: it only decides how much explore time is left if the
 * candidate leaves and comes back. A refusal (the walkthrough was submitted meanwhile) ends the tries.
 */
export function useExploreStart(token: string, shouldStart: boolean): void {
  useEffect(() => {
    if (!shouldStart) return;
    createSendQueue({ send: () => postExploreStart(token) }).enqueue(null);
  }, [token, shouldStart]);
}
