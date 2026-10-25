/**
 * Keeps each candidate's last Live activity answer for a few seconds and shares a read that is still
 * running, so any number of open pages and reviewers cost one sandbox read per candidate per TTL.
 * Per server instance, in memory. A failed read is not kept.
 */
export interface TtlCache<T> {
  /** The kept answer for `key` while fresh, the read in flight, or a new read through `load`. */
  get(key: string, nowMs: number, load: () => Promise<T>): Promise<T>;
}

interface Entry<T> {
  readonly startedMs: number;
  readonly value: Promise<T>;
}

export function createTtlCache<T>(ttlMs: number, maxEntries: number): TtlCache<T> {
  const entries = new Map<string, Entry<T>>();
  const forget = (key: string, entry: Entry<T>) => {
    if (entries.get(key) === entry) entries.delete(key);
  };
  return {
    get(key, nowMs, load) {
      const kept = entries.get(key);
      if (kept !== undefined && nowMs - kept.startedMs < ttlMs) return kept.value;
      if (kept !== undefined) entries.delete(key);
      // The oldest entry goes first once the map is full (Map keeps insertion order).
      const oldest = entries.size >= maxEntries ? entries.keys().next().value : undefined;
      if (oldest !== undefined) entries.delete(oldest);
      const entry: Entry<T> = { startedMs: nowMs, value: load() };
      entries.set(key, entry);
      entry.value.catch(() => forget(key, entry));
      return entry.value;
    },
  };
}
