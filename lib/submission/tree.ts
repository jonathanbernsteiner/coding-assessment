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

/** The file the viewer opens first: the candidate's NOTES.md, else the README, else the first file. */
export function defaultFile(paths: readonly string[]): string | null {
  return paths.find((path) => path === "NOTES.md") ?? paths.find((path) => path === "README.md") ?? paths[0] ?? null;
}
