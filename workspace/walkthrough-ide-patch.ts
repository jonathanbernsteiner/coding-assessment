/**
 * The walkthrough IDE is the workspace's OpenVSCode embedded in the record page. Two edits make
 * that work, applied in the IDE's own sandbox only (never in the workspace image):
 * - the connection token cookie becomes SameSite=None; Secure; Partitioned, because a SameSite=Lax
 *   cookie is not sent to an iframe on another site, and VS Code then answers 403 after its redirect;
 * - the workbench opens the explorer and a terminal on first load (`defaultLayout`), skips the trust
 *   question and hides the virtualenv and cache folders from the Explorer (the
 *   tree shows the repo only), on top of the image's own default settings (vscode-defaults.ts);
 *   the README itself opens rendered through the image's README start, as in the workspace's editor.
 * Each edit is found by an anchor that must match an exact number of times, so a new
 * OPENVSCODE_VERSION that moved the code fails the start instead of embedding a broken editor.
 */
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

/** Folders the Explorer leaves out: VS Code's own, then the virtualenv and caches. */
const HIDDEN_FOLDERS = ["**/.git", "**/.svn", "**/.hg", "**/CVS", "**/.DS_Store", "**/Thumbs.db", "**/.venv", "**/__pycache__", "**/.pytest_cache", "**/.ruff_cache", "**/.mypy_cache"] as const;

/**
 * Settings the walkthrough IDE adds to the image's defaults: no trust question and no virtualenv in
 * the tree. The image's "workbench.startupEditor": "readme" stays: VS Code then opens the folder's
 * README.md rendered ("[Preview] README.md", a locked Markdown preview with Open Source in its title
 * bar), a Rendered / Source switch. Opening it from the
 * defaultLayout instead, with `openWith` or an editor association, showed the source: those editors
 * open before the Markdown extension's preview editor is registered.
 */
export const IDE_DEFAULT_SETTINGS = {
  "security.workspace.trust.enabled": false,
  "files.exclude": Object.fromEntries(HIDDEN_FOLDERS.map((pattern) => [pattern, true])),
} as const;

/** VS Code's README start picks a README.md at the folder's root (startupPage.ts); any other first file opens from the defaultLayout, as source. */
const opensAsReadmeStart = (readme: string): boolean => readme.toLowerCase() === "readme.md";

const SERVER_JS = `${OPENVSCODE_DIR}/out/server-main.js`;
const WORKBENCH_JS = `${OPENVSCODE_DIR}/out/vs/code/browser/workbench/workbench.js`;
/** Where VS Code serializes the connection token cookie: the redirect after ?tkn= and the workbench page. */
const COOKIE_COUNT = 2;

/** The explorer on the left and a terminal below; a first file other than the root README.md opens in the editor. */
const defaultLayoutJs = (firstFile: string | null) => {
  const editors = firstFile === null ? "" : `editors:[{uri:{scheme:"vscode-remote",authority:window.location.host,path:${JSON.stringify(firstFile)}},openOnlyIfExists:true}],`;
  return `{${editors}views:[{id:"workbench.explorer.fileView"},{id:"terminal"}]}`;
};

const settingsEntries = JSON.stringify(IDE_DEFAULT_SETTINGS).slice(1, -1);

/**
 * The token cookie as SameSite=None; Secure; Partitioned, so the editor also works inside a page of
 * the app (an iframe on another site). The walkthrough IDE needs it, and so does the workspace's own
 * editor, which the candidate opens through /c/<token>/editor.
 */
const COOKIE_PATCH: SourcePatch = {
  file: SERVER_JS,
  anchor: String.raw`sameSite:"lax",maxAge:3600\*24\*7`,
  replacement: `sameSite:"none",secure:!0,partitioned:!0,maxAge:3600*24*7`,
  count: COOKIE_COUNT,
};

/** The edits for one challenge: its repo folder and README decide which file opens first, and how. */
export function idePatches(challenge: Pick<Challenge, "id" | "readme">): readonly SourcePatch[] {
  const firstFile = opensAsReadmeStart(challenge.readme) ? null : `${repoDirOf(challenge.id)}/${challenge.readme}`;
  return [
    COOKIE_PATCH,
    {
      // The image's patch (vscode-defaults.ts) left `{...JSON.parse(x),configurationDefaults:{…}` here.
      // The IDE's settings go after the image's, so they win where both set one.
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
