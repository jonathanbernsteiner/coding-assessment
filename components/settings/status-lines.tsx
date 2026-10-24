import type { ReactNode } from "react";

/** The one quiet line a section shows while something is not set up yet. */
export function CalmLine({ children }: { readonly children: ReactNode }) {
  return <p className="settings-calm">{children}</p>;
}

export type SaveStatus = { readonly isOk: boolean; readonly message: string } | null;

/** What the last save did: a short confirmation, or why it did not work. */
export function StatusLine({ status }: { readonly status: SaveStatus }) {
  if (status === null) return null;
  return (
    <p className={status.isOk ? "settings-saved" : "settings-failed"} role={status.isOk ? "status" : "alert"}>
      {status.message}
    </p>
  );
}
