"use client";

import { useMemo, useState } from "react";
import type { SubmittedFile } from "../../lib/submission/files.ts";
import { NOTES_PATH, NOTES_PROBLEMS } from "../../lib/submission/notes.ts";
import { buildTree, defaultFile, type TreeNode, walkthroughFirstFiles } from "../../lib/submission/tree.ts";
import { ChevronRightIcon } from "../icons.tsx";
import { FileContent } from "./file-content.tsx";

interface FileViewerProps {
  /** Null when the submitted files could not be loaded. */
  readonly files: readonly SubmittedFile[] | null;
  /** The challenge's README, opened first. */
  readonly readme: string;
}

interface TreeListProps {
  readonly nodes: readonly TreeNode[];
  readonly selected: string | null;
  readonly onSelect: (path: string) => void;
}

interface TreeFolderProps extends Omit<TreeListProps, "nodes"> {
  readonly node: Extract<TreeNode, { kind: "folder" }>;
}

/**
 * A folder with a chevron (the app's look, not the browser's triangle). Its files exist on the page
 * only while it is open, so a closed folder holds no buttons a screen reader or a check could reach
 * without a name.
 */
function TreeFolder({ node, selected, onSelect }: TreeFolderProps) {
  const [isOpen, setOpen] = useState(selected?.startsWith(`${node.path}/`) ?? false);
  return (
    <details open={isOpen} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="tree-folder">
        <ChevronRightIcon />
        {node.name}
      </summary>
      {isOpen ? <TreeList nodes={node.children} selected={selected} onSelect={onSelect} /> : null}
    </details>
  );
}

function TreeList({ nodes, selected, onSelect }: TreeListProps) {
  return (
    <ul className="tree-list">
      {nodes.map((node) => (
        <li key={node.path}>
          {node.kind === "folder" ? (
            <TreeFolder node={node} selected={selected} onSelect={onSelect} />
          ) : (
            <button
              type="button"
              className="tree-file"
              aria-current={node.path === selected ? "true" : undefined}
              onClick={() => onSelect(node.path)}
            >
              {node.name}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** "YOUR CODE": the submitted repo as a read-only tree and code view (when the browser IDE is not there). */
export function FileViewer({ files, readme }: FileViewerProps) {
  const paths = useMemo(() => files?.map((file) => file.path) ?? [], [files]);
  const tree = useMemo(() => buildTree(paths), [paths]);
  const [selected, setSelected] = useState<string | null>(() => defaultFile(paths, walkthroughFirstFiles(readme)));
  const file = files?.find((candidate) => candidate.path === selected) ?? null;

  if (files === null) {
    return (
      <section className="file-viewer file-viewer-empty">
        <p className="muted">Your submitted files can&apos;t be shown right now. Your walkthrough still records as usual.</p>
      </section>
    );
  }
  return (
    <section className="file-viewer">
      <nav className="file-tree" aria-label="Your submission">
        <p className="panel-label">Your submission</p>
        <TreeList nodes={tree} selected={selected} onSelect={setSelected} />
        {paths.includes(NOTES_PATH) ? null : <p className="muted tree-note">{NOTES_PROBLEMS.missing}</p>}
      </nav>
      <div className="code-pane">
        <FileContent key={file?.path ?? ""} file={file} />
      </div>
    </section>
  );
}
