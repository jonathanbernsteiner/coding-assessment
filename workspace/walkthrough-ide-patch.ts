import type { Challenge } from "../lib/challenges/schema.ts";
import { OPENVSCODE_DIR, repoDirOf } from "./config.ts";

/** A text replacement in one file of the OpenVSCode install. */
export interface SourcePatch {
  readonly file: string;
  /** Regular expression source, applied globally. */
  readonly anchor: string;
  readonly replacement: string;
  /** How often the anchor must match; anything else means the code moved. */
  readonly count: number;
}

const HIDDEN_FOLDERS = ["**/.git", "**/.svn", "**/.hg", "**/CVS", "**/.DS_Store", "**/Thumbs.db", "**/.venv", "**/__pycache__", "**/.pytest_cache", "**/.ruff_cache", "**/.mypy_cache"] as const;

const MARKDOWN_PREVIEW = "vscode.markdown.preview.editor";

/**
 * Settings the walkthrough IDE adds to the image's defaults: no welcome tab, no trust question, no
 * virtualenv in the tree, and Markdown opened rendered (the defaultLayout's own `openWith` was not
 * honoured: the Preview run of Oct 26 still showed README.md as source).
 */
export const IDE_DEFAULT_SETTINGS = {
  "workbench.startupEditor": "none",
  "security.workspace.trust.enabled": false,
  "files.exclude": Object.fromEntries(HIDDEN_FOLDERS.map((pattern) => [pattern, true])),
  "workbench.editorAssociations": { "*.md": MARKDOWN_PREVIEW },
} as const;

const SERVER_JS = `${OPENVSCODE_DIR}/out/server-main.js`;
const WORKBENCH_JS = `${OPENVSCODE_DIR}/out/vs/code/browser/workbench/workbench.js`;
/** Where VS Code serializes the connection token cookie: the redirect after ?tkn= and the workbench page. */
const COOKIE_COUNT = 2;

const defaultLayoutJs = (firstFile: string) =>
  `{editors:[{uri:{scheme:"vscode-remote",authority:window.location.host,path:${JSON.stringify(firstFile)}},` +
  `openOnlyIfExists:true}],` +
  `views:[{id:"workbench.explorer.fileView"},{id:"terminal"}]}`;

const settingsEntries = JSON.stringify(IDE_DEFAULT_SETTINGS).slice(1, -1);

const COOKIE_PATCH: SourcePatch = {
  file: SERVER_JS,
  anchor: String.raw`sameSite:"lax",maxAge:3600\*24\*7`,
  replacement: `sameSite:"none",secure:!0,partitioned:!0,maxAge:3600*24*7`,
  count: COOKIE_COUNT,
};

/** The edits for one challenge: its repo folder and README decide which file opens first. */
export function idePatches(challenge: Pick<Challenge, "id" | "readme">): readonly SourcePatch[] {
  const firstFile = `${repoDirOf(challenge.id)}/${challenge.readme}`;
  return [
    COOKIE_PATCH,
    {
      // The image's patch (vscode-defaults.ts) left `{...JSON.parse(x),configurationDefaults:{…}` here.
      // The IDE's settings go after the image's, so they win (its "readme" start becomes "none").
      file: WORKBENCH_JS,
      anchor: String.raw`(\{\.\.\.JSON\.parse\(\w+\),)configurationDefaults:(\{[^{}]*\})`,
      replacement: `$1defaultLayout:${defaultLayoutJs(firstFile)},configurationDefaults:{...$2,${settingsEntries}}`,
      count: 1,
    },
  ];
}

/** One patch applied to a file's text. Throws when the anchor does not match exactly `count` times. Pure. */
export function applyPatch(source: string, patch: SourcePatch): string {
  const anchor = new RegExp(patch.anchor, "g");
  const found = source.match(anchor)?.length ?? 0;
  if (found !== patch.count) throw new Error(`${patch.file}: expected ${patch.count} match(es) of the IDE patch anchor, found ${found}`);
  return source.replace(anchor, patch.replacement);
}

/** The same in the sandbox, run with OpenVSCode's own node; every file is checked before any is written. */
const PATCH_JS = `
const fs = require("fs");
const patches = JSON.parse(process.argv[2]);
const results = patches.map((patch) => {
  const anchor = new RegExp(patch.anchor, "g");
  const source = fs.readFileSync(patch.file, "utf8");
  const found = (source.match(anchor) || []).length;
  if (found !== patch.count) { console.error(patch.file + ": expected " + patch.count + " match(es), found " + found); process.exit(1); }
  return { file: patch.file, text: source.replace(anchor, patch.replacement) };
});
results.forEach((result) => fs.writeFileSync(result.file, result.text));
`;

const PATCH_FILE = "/tmp/walkthrough-ide-patch.cjs";

/** Shell script that applies these patches inside the sandbox. */
function patchScript(patches: readonly SourcePatch[]): string {
  return `
cat > ${PATCH_FILE} <<'JS'
${PATCH_JS}
JS
${OPENVSCODE_DIR}/node ${PATCH_FILE} '${JSON.stringify(patches).replaceAll("'", "'\\''")}'
`;
}

/** Shell script that applies the challenge's idePatches inside the sandbox. */
export function idePatchScript(challenge: Pick<Challenge, "id" | "readme">): string {
  return patchScript(idePatches(challenge));
}

/** The workspace's editor, at boot before it starts: only the cookie, so it opens inside /c/<token>/editor. */
export function embedPatchScript(): string {
  return patchScript([COOKIE_PATCH]);
}
