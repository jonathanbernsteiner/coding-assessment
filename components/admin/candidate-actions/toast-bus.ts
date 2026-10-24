"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { ToastMessage } from "./toast.tsx";

/**
 * One toast for the whole page, kept outside the components: a card menu that toasts and then leaves
 * the board (withdrawn, deleted, invited from Awaiting invite) still gets its toast shown by whichever
 * ToastHost is still mounted. The first mounted host renders; the others stay quiet.
 */
interface BusState {
  readonly message: ToastMessage | null;
  /** Raised on every show, so the same text twice still restarts the timer. */
  readonly serial: number;
}

let state: BusState = { message: null, serial: 0 };
let hosts: readonly symbol[] = [];
let listeners: readonly (() => void)[] = [];

const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners = [...listeners, listener];
  return () => {
    listeners = listeners.filter((other) => other !== listener);
  };
};

export function showToast(message: ToastMessage): void {
  state = { message, serial: state.serial + 1 };
  notify();
}

export function clearToast(): void {
  if (state.message === null) return;
  state = { message: null, serial: state.serial };
  notify();
}

/** The current toast and whether this host is the one to render it. */
export function useToastBus(id: symbol): { readonly message: ToastMessage | null; readonly serial: number; readonly isRenderer: boolean } {
  const current = useSyncExternalStore(subscribe, () => state, () => state);
  const isRenderer = useSyncExternalStore(subscribe, () => hosts[0] === id, () => false);
  useEffect(() => {
    hosts = [...hosts, id];
    notify();
    return () => {
      hosts = hosts.filter((other) => other !== id);
      notify();
    };
  }, [id]);
  return { message: current.message, serial: current.serial, isRenderer };
}
