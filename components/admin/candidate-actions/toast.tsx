"use client";

import { useEffect } from "react";
import "./toast.css";

/** How long a toast stays. */
const TOAST_MS = 4_000;

/** One line, and an optional second muted line ("Email sent", "Re-sent to ada@example.com"). */
export interface ToastMessage {
  readonly title: string;
  readonly detail?: string;
  readonly tone?: "neutral" | "danger";
}

interface ToastProps {
  readonly message: ToastMessage | null;
  readonly onDone: () => void;
}

/** A small notice bottom right in the app's look (2 px corners, shadow-md), gone after 4 s. */
export function Toast({ message, onDone }: ToastProps) {
  useEffect(() => {
    if (message === null) return;
    const timer = setTimeout(onDone, TOAST_MS);
    return () => clearTimeout(timer);
  }, [message, onDone]);
  if (message === null) return null;
  return (
    <div className={message.tone === "danger" ? "ui-toast ui-toast--danger" : "ui-toast"} role="status">
      <p className="ui-toast-title">{message.title}</p>
      {message.detail === undefined ? null : <p className="ui-toast-detail">{message.detail}</p>}
    </div>
  );
}
