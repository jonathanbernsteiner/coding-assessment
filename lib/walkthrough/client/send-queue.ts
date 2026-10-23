/**
 * Sends items one at a time, in order, and retries the head item until it goes through,
 * so a flaky connection delays the upload instead of losing it. A PermanentSendError
 * (the server refused the item) stops the queue: retrying would only repeat the refusal.
 */
export class PermanentSendError extends Error {
  name = "PermanentSendError";
}

export interface QueueStatus {
  readonly pending: number;
  /** The head item failed at least once and waits for its next try. */
  readonly isRetrying: boolean;
  /** Why the server refused an item; the queue has stopped. */
  readonly failure: string | null;
}

export const IDLE_STATUS: QueueStatus = { pending: 0, isRetrying: false, failure: null };
/** Waits between tries of the same item; the last one repeats. */
export const RETRY_DELAYS_MS: readonly number[] = [1_000, 2_000, 4_000, 8_000, 15_000];

export interface SendQueue<T, R> {
  /** Resolves with the send result once the item went through; rejects when the queue stopped. */
  push(item: T): Promise<R>;
  /** Fire and forget: problems show up in the status instead. */
  enqueue(item: T): void;
  /** Resolves once everything pushed so far went through; rejects when the queue stopped. */
  drained(): Promise<void>;
  /** Skips the wait before the next try. */
  retryNow(): void;
}

interface Entry<T, R> {
  readonly item: T;
  readonly resolve: (result: R) => void;
  readonly reject: (error: unknown) => void;
}

interface Waiter {
  readonly resolve: () => void;
  readonly reject: (error: unknown) => void;
}

export interface SendQueueOptions<T, R> {
  readonly send: (item: T) => Promise<R>;
  readonly onStatus?: (status: QueueStatus) => void;
  readonly retryDelaysMs?: readonly number[];
}

class RetryingSendQueue<T, R> implements SendQueue<T, R> {
  readonly #send: (item: T) => Promise<R>;
  readonly #onStatus: (status: QueueStatus) => void;
  readonly #retryDelaysMs: readonly number[];
  #entries: readonly Entry<T, R>[] = [];
  #waiters: readonly Waiter[] = [];
  #failures = 0;
  #stopped: PermanentSendError | null = null;
  #isPumping = false;
  #wake: (() => void) | null = null;

  constructor({ send, onStatus, retryDelaysMs = RETRY_DELAYS_MS }: SendQueueOptions<T, R>) {
    this.#send = send;
    this.#onStatus = onStatus ?? (() => undefined);
    this.#retryDelaysMs = retryDelaysMs;
  }

  push(item: T): Promise<R> {
    if (this.#stopped !== null) return Promise.reject(this.#stopped);
    const pushed = new Promise<R>((resolve, reject) => {
      this.#entries = [...this.#entries, { item, resolve, reject }];
    });
    this.#report();
    void this.#pump();
    return pushed;
  }

  enqueue(item: T): void {
    // The failure is reported through onStatus; nobody awaits this promise.
    this.push(item).catch(() => undefined);
  }

  drained(): Promise<void> {
    if (this.#stopped !== null) return Promise.reject(this.#stopped);
    if (this.#entries.length === 0) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      this.#waiters = [...this.#waiters, { resolve, reject }];
    });
  }

  retryNow(): void {
    this.#wake?.();
  }

  #report(): void {
    this.#onStatus({ pending: this.#entries.length, isRetrying: this.#failures > 0, failure: this.#stopped?.message ?? null });
  }

  #pause(ms: number): Promise<void> {
    return new Promise<void>((resolve) => {
      const done = () => {
        this.#wake = null;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, ms);
      this.#wake = done;
    });
  }

  async #pump(): Promise<void> {
    if (this.#isPumping) return;
    this.#isPumping = true;
    while (this.#entries.length > 0 && this.#stopped === null) {
      await this.#sendHead(this.#entries[0]);
      this.#report();
    }
    this.#isPumping = false;
    this.#settleWaiters();
  }

  async #sendHead(head: Entry<T, R>): Promise<void> {
    try {
      const result = await this.#send(head.item);
      this.#entries = this.#entries.slice(1);
      this.#failures = 0;
      head.resolve(result);
    } catch (error: unknown) {
      if (error instanceof PermanentSendError) return this.#stop(error);
      this.#failures += 1;
      this.#report();
      await this.#pause(this.#retryDelaysMs[Math.min(this.#failures, this.#retryDelaysMs.length) - 1] ?? 0);
    }
  }

  #stop(error: PermanentSendError): void {
    this.#stopped = error;
    const dropped = this.#entries;
    this.#entries = [];
    dropped.forEach((entry) => entry.reject(error));
  }

  #settleWaiters(): void {
    if (this.#stopped === null && this.#entries.length > 0) return;
    const settled = this.#waiters;
    const stopped = this.#stopped;
    this.#waiters = [];
    settled.forEach((waiter) => (stopped === null ? waiter.resolve() : waiter.reject(stopped)));
  }
}

export function createSendQueue<T, R>(options: SendQueueOptions<T, R>): SendQueue<T, R> {
  return new RetryingSendQueue(options);
}
