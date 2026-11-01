import Link from "next/link";
import type { SubmittedRepo } from "../../lib/services/submitted-files.ts";
import { type ReviewList, reviewPath } from "../../lib/review/tabs.ts";
import type { SubmittedFile } from "../../lib/submission/files.ts";
import { buildTree, defaultFile, reviewFirstFiles, type TreeNode } from "../../lib/submission/tree.ts";
import { PanelLeftIcon } from "../admin/ui/icons.tsx";
import { DownloadIcon } from "../admin/board/board-icons.tsx";
import { REVIEW_TEXT } from "./texts.ts";

interface CodeTabProps {
  readonly reviewId: string;
  /** The submitted repo: files, none, or unreadable with the reason. */
  readonly repo: SubmittedRepo;
  readonly selected: string | null;
  /** The challenge's README, shown when NOTES.md is missing. */
  readonly readme: string;
  /** The list the reviewer came from, kept on the file links (lib/review/list-context.ts). */
  readonly list: ReviewList;
  /** False before the submit: nothing is collected yet, so the tab says when it will be (not "the workspace was already gone"). */
  readonly isSubmitted: boolean;
}

const NOTES_FILE = "NOTES.md";

/** The candidate's notes are what a reviewer reads first: pin them to the top of the tree. */
function notesFirst(nodes: readonly TreeNode[]): readonly TreeNode[] {
  const notes = nodes.filter((node) => node.kind === "file" && node.path === NOTES_FILE);
  return [...notes, ...nodes.filter((node) => !notes.includes(node))];
}

/** The zip of the submitted repo (app/r/[reviewId]/download), behind the reviewer login. */
const downloadHref = (reviewId: string) => `/r/${reviewId}/download`;

interface TreeLinksProps {
  readonly fileHref: (path: string) => string;
  readonly nodes: readonly TreeNode[];
  readonly selected: string;
}

function TreeLinks({ fileHref, nodes, selected }: TreeLinksProps) {
  return (
    <ul className="tree-list">
      {nodes.map((node) => (
        <li key={node.path}>
          {node.kind === "folder" ? (
            <details open={selected.startsWith(`${node.path}/`)}>
              <summary className="tree-folder">{node.name}</summary>
              <TreeLinks fileHref={fileHref} nodes={node.children} selected={selected} />
            </details>
          ) : (
            <Link className="tree-file" href={fileHref(node.path)} aria-current={node.path === selected ? "page" : undefined}>
              {node.name}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The file's lines, each with its number (the `.code-line` counter) and a `#L<n>` anchor. */
function CodeLines({ file }: { readonly file: SubmittedFile }) {
  if (file.content === null) return <p className="code-empty muted">{REVIEW_TEXT.notShown(file.path)}</p>;
  const lines = file.content.endsWith("\n") ? file.content.slice(0, -1).split("\n") : file.content.split("\n");
  return (
    <pre className="code" aria-label={REVIEW_TEXT.contentsOf(file.path)}>
      <code>
        {lines.map((line, index) => (
          <span key={index} id={`L${index + 1}`} className="code-line">
            {line}
            {"\n"}
          </span>
        ))}
      </code>
    </pre>
  );
}

/** What the tab says instead of the viewer: nothing collected, or the stored archive unreadable (with why). */
function RepoNotice({ repo }: { readonly repo: Exclude<SubmittedRepo, { kind: "files" }> | { readonly kind: "empty" } }) {
  if (repo.kind === "unreadable") {
    return (
      <div className="dx-card review-code-empty review-code-unreadable" role="status">
        <p>{REVIEW_TEXT.codeUnreadable}</p>
        <p className="dx-muted">{repo.reason}</p>
      </div>
    );
  }
  return <p className="dx-card review-code-empty dx-muted">{repo.kind === "none" ? REVIEW_TEXT.codeNone : REVIEW_TEXT.codeEmpty}</p>;
}

/**
 * The submitted repo, read-only, in one framed card: "Final submission" with "Download
 * submission" at its right, the FILES tree, the viewer with line numbers.
 */
export function CodeTab({ reviewId, repo, selected, readme, list, isSubmitted }: CodeTabProps) {
  if (!isSubmitted) return <p className="dx-card review-code-empty dx-muted">{REVIEW_TEXT.codeNotYet}</p>;
  if (repo.kind !== "files") return <RepoNotice repo={repo} />;
  const { files } = repo;
  if (files.length === 0) return <RepoNotice repo={{ kind: "empty" }} />;
  const paths = files.map((file) => file.path);
  const first = defaultFile(paths, reviewFirstFiles(readme));
  const current = files.find((file) => file.path === selected) ?? files.find((file) => file.path === first) ?? files[0];
  return (
    <section className="review-code" aria-label={REVIEW_TEXT.finalSubmission}>
      <header className="review-code-head">
        <PanelLeftIcon />
        <h2>{REVIEW_TEXT.finalSubmission}</h2>
        <a className="ui-button ui-button--secondary ui-button--sm review-download" href={downloadHref(reviewId)} download title={REVIEW_TEXT.downloadHint}>
          <DownloadIcon />
          {REVIEW_TEXT.download}
        </a>
      </header>
      <div className="file-viewer review-code-viewer">
        <nav className="file-tree" aria-label={REVIEW_TEXT.submittedRepo}>
          <p className="panel-label">{REVIEW_TEXT.files}</p>
          <TreeLinks fileHref={(path) => reviewPath(reviewId, "code", { file: path, list })} nodes={notesFirst(buildTree(paths))} selected={current.path} />
        </nav>
        <div className="code-pane">
          <p className="code-path">{current.path}</p>
          <CodeLines file={current} />
        </div>
      </div>
    </section>
  );
}
