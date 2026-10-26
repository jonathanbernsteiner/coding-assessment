"use client";

import type { SubmittedFile } from "../../lib/submission/files.ts";
import type { IdeView } from "../../lib/walkthrough/client/ide-wait.ts";
import { FileViewer } from "./file-viewer.tsx";
import { IdeFrame } from "./ide-frame.tsx";
import { useWalkthroughIde } from "./use-walkthrough-ide.ts";

export const IDE_TEXT = {
  starting: "Starting your browser IDE with a terminal…",
  failed: "The browser IDE with a terminal couldn't start. Your code is shown read only instead.",
} as const;

interface CodeAreaViewProps {
  readonly ide: IdeView;
  readonly files: readonly SubmittedFile[] | null;
  /** The challenge's README, which the read-only view opens first. */
  readonly readme: string;
}

/** The IDE once it runs; until then, or when it can't start, the read-only view with a plain line above it. */
export function CodeAreaView({ ide, files, readme }: CodeAreaViewProps) {
  if (ide.status === "ready") return <IdeFrame url={ide.url} />;
  const notice = ide.status === "starting" ? IDE_TEXT.starting : ide.reason === "failed" ? IDE_TEXT.failed : null;
  return (
    <div className="code-area">
      {notice === null ? null : <p className="ide-notice muted" role="status">{notice}</p>}
      <FileViewer files={files} readme={readme} />
    </div>
  );
}

interface CodeAreaProps {
  readonly token: string;
  readonly files: readonly SubmittedFile[] | null;
  readonly readme: string;
}

/** Left of the record page: the submitted code, in the browser IDE with a terminal when it starts. */
export function CodeArea({ token, files, readme }: CodeAreaProps) {
  return <CodeAreaView ide={useWalkthroughIde(token)} files={files} readme={readme} />;
}
