/**
 * Runs in the browser before the app. zod compiles fast parsers with `new Function` when eval is
 * allowed; our Content-Security-Policy forbids eval (lib/server/security-headers.ts), so zod would
 * probe for it and the browser would log a CSP violation on every page. Without JIT it never probes.
 *
 * zod keeps its settings on one global object and adopts the one it finds there when it loads, so the
 * setting goes there without importing zod: a page whose components never parse (the candidate pages)
 * then loads no zod at all. test/zod-jitless.test.ts checks that zod still reads that global.
 */
import { setZodJitless } from "./lib/zod-jitless.ts";

setZodJitless(globalThis);
