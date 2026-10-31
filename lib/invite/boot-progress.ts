import { SECOND_MS } from "./timer.ts";


export const BOOT_EXPECTED_MS = 60 * SECOND_MS;
/** The bar holds here until the workspace is ready, so it never looks done before it is. */
export const BOOT_BAR_HOLD_PERCENT = 95;

/** The boot's steps in the order it runs them: the sandbox from the snapshot (the long part), then the editor. */
export const BOOT_PHASES = ["environment", "editor"] as const;
export type BootPhase = (typeof BOOT_PHASES)[number];

/** When each step starts showing: the editor once the environment's usual 60 s are over. */
const PHASE_FROM_MS: Readonly<Record<BootPhase, number>> = { environment: 0, editor: BOOT_EXPECTED_MS };

/** The step the boot most likely is in this long after it started. */
export function bootPhaseAt(elapsedMs: number): BootPhase {
  return BOOT_PHASES.findLast((phase) => elapsedMs >= PHASE_FROM_MS[phase]) ?? "environment";
}

/** How full the bar is, 0 to BOOT_BAR_HOLD_PERCENT. */
export function bootPercent(elapsedMs: number): number {
  const percent = (Math.max(0, elapsedMs) / BOOT_EXPECTED_MS) * 100;
  return Math.min(BOOT_BAR_HOLD_PERCENT, percent);
}

/** "39s": whole seconds since the boot started. Rounds down, so a second counts once it is over. */
export function formatBootSeconds(elapsedMs: number): string {
  return `${Math.floor(Math.max(0, elapsedMs) / SECOND_MS)}s`;
}
