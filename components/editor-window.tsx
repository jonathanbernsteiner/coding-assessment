"use client";

import { AutoRefresh } from "./auto-refresh.tsx";

/** Checks for the submit (by the candidate's page or time up) this often. */
const SUBMIT_CHECK_MS = 5_000;

/** The tab after the submit. */
const EDITOR_CLOSED_TEXT = {
  title: "Assessment submitted",
  text: "This workspace was shut down because the assessment is submitted.",
  close: "Nothing else to do in this tab.",
} as const;

/**
 * The browser editor in the whole window under the app's top bar. The page checks every few seconds
 * and, once the assessment is submitted, shows that instead of VS Code's reconnect spinner.
 */
export function EditorWindow({ url }: { readonly url: string }) {
  return (
    <div className="editor-window">
      <iframe src={url} title="Your workspace" allow="clipboard-read; clipboard-write" referrerPolicy="no-referrer" />
      <AutoRefresh intervalMs={SUBMIT_CHECK_MS} />
    </div>
  );
}

/** What the editor's tab says once the assessment is submitted. */
export function EditorClosed() {
  return (
    <section className="card editor-closed" aria-labelledby="editor-closed-title">
      <h2 id="editor-closed-title">{EDITOR_CLOSED_TEXT.title}</h2>
      <p>{EDITOR_CLOSED_TEXT.text}</p>
      <p className="muted">{EDITOR_CLOSED_TEXT.close}</p>
    </section>
  );
}
