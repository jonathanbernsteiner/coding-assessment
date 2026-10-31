"use client";

import { useState } from "react";
import type { SubmittedFile } from "../../lib/submission/files.ts";
import { MarkdownView } from "../markdown-view.tsx";

const VIEW_MODES = [
  { id: "rendered", label: "Rendered" },
  { id: "source", label: "Source" },
] as const;
type ViewMode = (typeof VIEW_MODES)[number]["id"];

const isMarkdown = (path: string) => path.toLowerCase().endsWith(".md");

function SourceLines({ file, content }: { readonly file: SubmittedFile; readonly content: string }) {
  return (
    <pre className="code" aria-label={`Contents of ${file.path}`}>
      <code>
        {content.split("\n").map((line, index) => (
          <span key={index} className="code-line">
            {line}
            {"\n"}
          </span>
        ))}
      </code>
    </pre>
  );
}

interface ModeSwitchProps {
  readonly mode: ViewMode;
  readonly onChange: (mode: ViewMode) => void;
}

function ModeSwitch({ mode, onChange }: ModeSwitchProps) {
  return (
    <div className="segments view-switch" role="group" aria-label="View">
      {VIEW_MODES.map(({ id, label }) => (
        <button key={id} type="button" className="segment view-switch-button" aria-pressed={mode === id} onClick={() => onChange(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Whitespace only counts as empty: a rendered pane would just be blank. */
const isEmptyFile = (file: SubmittedFile) => file.content !== null && file.content.trim() === "";

function FileBody({ file, isRendered }: { readonly file: SubmittedFile; readonly isRendered: boolean }) {
  if (file.content === null) return <p className="code-empty muted">{file.path} is not shown here (binary or very large).</p>;
  if (isEmptyFile(file)) return <p className="code-empty muted">{file.path} is empty.</p>;
  if (!isRendered) return <SourceLines file={file} content={file.content} />;
  return (
    <div className="rendered-file">
      <MarkdownView text={file.content} />
    </div>
  );
}

interface FileContentProps {
  readonly file: SubmittedFile | null;
}

/**
 * The centre of the record page: the path, then the file read-only. Markdown (README.md,
 * NOTES.md) opens rendered with a switch to its source.
 * Remount per file (key) so every file opens in its default view.
 */
export function FileContent({ file }: FileContentProps) {
  const [mode, setMode] = useState<ViewMode>("rendered");
  if (file === null) return <p className="code-empty muted">Pick a file on the left.</p>;
  const canRender = file.content !== null && !isEmptyFile(file) && isMarkdown(file.path);
  return (
    <>
      <div className="code-path">
        <span>{file.path}</span>
        {canRender ? <ModeSwitch mode={mode} onChange={setMode} /> : null}
      </div>
      <FileBody file={file} isRendered={canRender && mode === "rendered"} />
    </>
  );
}
