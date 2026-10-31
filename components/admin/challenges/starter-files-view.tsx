import Link from "next/link";
import { starterFilePath } from "../../../lib/challenges/catalog.ts";
import type { SubmittedFile } from "../../../lib/submission/files.ts";
import { buildTree, defaultFile, type TreeNode } from "../../../lib/submission/tree.ts";
import { Icon } from "../../icons.tsx";
import { FileContent } from "../../walkthrough/file-content.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

/** The tree icons (lucide folder and file): blue folders, grey files, coloured by challenges.css. */
const FolderIcon = () => (
  <Icon className="tree-icon">
    <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
  </Icon>
);

const FileIcon = () => (
  <Icon className="tree-icon">
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
  </Icon>
);

interface TreeLinksProps {
  readonly challengeId: string;
  readonly nodes: readonly TreeNode[];
  readonly selected: string;
}

/** Folders open around the selected file; each file is a link, so the URL names the open file. */
function TreeLinks({ challengeId, nodes, selected }: TreeLinksProps) {
  return (
    <ul className="tree-list">
      {nodes.map((node) => (
        <li key={node.path}>
          {node.kind === "folder" ? (
            <details open={selected.startsWith(`${node.path}/`)}>
              <summary className="tree-folder">
                <FolderIcon />
                {node.name}
              </summary>
              <TreeLinks challengeId={challengeId} nodes={node.children} selected={selected} />
            </details>
          ) : (
            <Link className="tree-file" href={starterFilePath(challengeId, node.path)} aria-current={node.path === selected ? "true" : undefined} scroll={false}>
              <FileIcon />
              {node.name}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

interface StarterFilesViewProps {
  readonly challengeId: string;
  /** Null when the starter folder could not be read. */
  readonly files: readonly SubmittedFile[] | null;
  /** The challenge's README, open first. */
  readonly readme: string;
  readonly selected: string | null;
}

/** The first tab: the starter code as a tree, the README open first, Markdown rendered with a switch to its source. */
export function StarterFilesView({ challengeId, files, readme, selected }: StarterFilesViewProps) {
  if (files === null || files.length === 0) return <p className="challenge-files-error">{CHALLENGE_TEXT.filesUnreadable}</p>;
  const paths = files.map((file) => file.path);
  const current = files.find((file) => file.path === selected) ?? files.find((file) => file.path === defaultFile(paths, [readme])) ?? files[0];
  return (
    <section className="file-viewer challenge-files" aria-label={CHALLENGE_TEXT.files}>
      <nav className="file-tree" aria-label={CHALLENGE_TEXT.files}>
        <p className="panel-label">{CHALLENGE_TEXT.files}</p>
        <TreeLinks challengeId={challengeId} nodes={buildTree(paths)} selected={current.path} />
      </nav>
      <div className="code-pane">
        <FileContent key={current.path} file={current} />
      </div>
    </section>
  );
}
