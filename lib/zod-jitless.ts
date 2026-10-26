/** Where zod keeps its settings (zod/v4/core, core.js): `globalThis.__zod_globalConfig`, adopted when zod loads. */
export const ZOD_CONFIG_GLOBAL = "__zod_globalConfig";

type ZodConfigHolder = { [ZOD_CONFIG_GLOBAL]?: { jitless?: boolean } };

/** Turns zod's JIT off on `scope` (the browser's globalThis), before or after zod loaded. Pure apart from that one setting. */
export function setZodJitless(scope: object): void {
  const holder = scope as ZodConfigHolder;
  const existing = holder[ZOD_CONFIG_GLOBAL];
  // zod loaded already: its own settings object, which it keeps a reference to.
  if (existing !== undefined) existing.jitless = true;
  else holder[ZOD_CONFIG_GLOBAL] = { jitless: true };
}
