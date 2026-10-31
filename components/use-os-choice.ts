"use client";

import { useCallback } from "react";
import { detectOs, OPERATING_SYSTEMS, type OsId } from "../lib/editor-commands.ts";
import { useStoredChoice } from "./use-stored-choice.ts";

const OS_IDS = OPERATING_SYSTEMS.map(({ id }) => id);

/**
 * The candidate's operating system for the commands: the one picked in step 1, else the browser's.
 * Step 1's picker and the AI tools tab's forward line read the same stored choice, so both
 * commands are written for the same shell (npx.cmd on Windows).
 */
export function useOsChoice() {
  const defaultOs = useCallback((): OsId => detectOs(navigator.userAgent), []);
  return useStoredChoice("os", OS_IDS, defaultOs);
}
