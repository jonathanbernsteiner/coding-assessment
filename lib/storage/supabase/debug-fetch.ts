/**
 * STORAGE_DEBUG=1 logs every Supabase round trip (REST and Storage) with its duration, so the speed
 * harness (scripts/speed) can count the calls one page makes. Off by default: no wrapper, no log.
 */
const STORAGE_DEBUG = process.env.STORAGE_DEBUG === "1";
const LOG_PREFIX = "[supabase]";

function describe(input: RequestInfo | URL, init: RequestInit | undefined): string {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  const method = init?.method ?? (typeof input === "object" && "method" in input ? input.method : "GET");
  return `${method} ${url.pathname}${url.search}`;
}

/** The fetch Supabase calls run through: the platform's, or one that logs each call while STORAGE_DEBUG is on. */
export const storageFetch: typeof fetch = STORAGE_DEBUG
  ? async (input, init) => {
      const started = performance.now();
      try {
        return await fetch(input, init);
      } finally {
        console.log(`${LOG_PREFIX} ${(performance.now() - started).toFixed(0)}ms ${describe(input, init)}`);
      }
    }
  : fetch;

export const isStorageDebug = () => STORAGE_DEBUG;
