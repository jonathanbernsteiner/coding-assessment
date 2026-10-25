/**
 * Runs in the browser before the app. zod compiles fast parsers with `new Function` when eval is
 * allowed; our Content-Security-Policy forbids eval (lib/server/security-headers.ts), so zod would
 * probe for it and the browser would log a CSP violation on every page. Without JIT it never probes.
 */
import { z } from "zod";

z.config({ jitless: true });
