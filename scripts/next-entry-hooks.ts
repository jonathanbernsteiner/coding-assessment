/**
 * Lets plain Node run the app's route handlers outside Next.js (pnpm e2e:ssh): the app imports
 * "next/server" and "next/headers" as the bundler resolves them, but the next package has no exports
 * map, so Node's ESM loader only finds "next/server.js". Loaded with `node --import` before the script.
 * Outside a request, `after()` and `headers()` throw; the app catches both (lib/server/notification-trigger.ts).
 */
import { registerHooks } from "node:module";

const NEXT_ENTRY = /^next\/[a-z-]+$/;

registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(NEXT_ENTRY.test(specifier) ? `${specifier}.js` : specifier, context);
  },
});
