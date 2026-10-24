/** Pure helpers for the file tree of the record page; shared by server tests and the browser. */
export type TreeNode =
  | { readonly kind: "folder"; readonly name: string; readonly path: string; readonly children: readonly TreeNode[] }
  | { readonly kind: "file"; readonly name: string; readonly path: string };

function byFoldersFirst(a: TreeNode, b: TreeNode): number {
  if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
  return a.name.localeCompare(b.name);
}

/** Builds a folder tree from "a/b/c.py" paths: folders first, then files, each alphabetical. */
export function buildTree(paths: readonly string[], parent: string = ""): TreeNode[] {
  const groups = Object.groupBy(paths, (path) => path.split("/")[0] ?? "");
  return Object.entries(groups)
    .map(([name, members = []]): TreeNode => {
      const path = parent === "" ? name : `${parent}/${name}`;
      const nested = members.filter((member) => member.includes("/")).map((member) => member.slice(name.length + 1));
      if (nested.length === 0) return { kind: "file", name, path };
      return { kind: "folder", name, path, children: buildTree(nested, path) };
    })
    .sort(byFoldersFirst);
}

/** Reviewers read the candidate's NOTES.md first, then the README. */
export const REVIEW_FIRST_FILES = ["NOTES.md", "README.md"] as const;
export const WALKTHROUGH_FIRST_FILES = ["README.md", "NOTES.md"] as const;

/** The file a viewer opens first: the first of `preferred` that exists, else the first file. */
export function defaultFile(paths: readonly string[], preferred: readonly string[] = REVIEW_FIRST_FILES): string | null {
  return preferred.find((path) => paths.includes(path)) ?? paths[0] ?? null;
}
