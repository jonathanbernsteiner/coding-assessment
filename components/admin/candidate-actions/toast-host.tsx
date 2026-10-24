"use client";

import { useRef } from "react";
import { Toast } from "./toast.tsx";
import { clearToast, useToastBus } from "./toast-bus.ts";

/** Renders the page's toast from the bus; mount one wherever a card menu or a page dialog lives. */
export function ToastHost() {
  const id = useRef(Symbol("toast-host"));
  const { message, serial, isRenderer } = useToastBus(id.current);
  if (!isRenderer) return null;
  return <Toast key={serial} message={message} onDone={clearToast} />;
}
