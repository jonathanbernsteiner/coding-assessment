/**
 * The walkthrough IDE is the workspace's OpenVSCode embedded in the record page. Two edits make
 * that work, applied in the IDE's own sandbox only (never in the workspace image):
 * - the connection token cookie becomes SameSite=None; Secure; Partitioned, because a SameSite=Lax
 *   cookie is not sent to an iframe on another site, and VS Code then answers 403 after its redirect;
 * - the workbench opens the challenge's README (as source; VS Code's preview button renders it) and
 *   a terminal on first load (`defaultLayout`) and skips the welcome tab, on top of the image's own
 *   default settings (vscode-defaults.ts).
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

/** Settings the walkthrough IDE adds to the image's defaults: no welcome tab, no trust question. */
export const IDE_DEFAULT_SETTINGS = {
  "workbench.startupEditor": "none",
  "security.workspace.trust.enabled": false,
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

/** The edits for one challenge: its repo folder and README decide which file opens first. */
export function idePatches(challenge: Pick<Challenge, "id" | "readme">): readonly SourcePatch[] {
  const firstFile = `${repoDirOf(challenge.id)}/${challenge.readme}`;
  return [
    {
      file: SERVER_JS,
      anchor: String.raw`sameSite:"lax",maxAge:3600\*24\*7`,
      replacement: `sameSite:"none",secure:!0,partitioned:!0,maxAge:3600*24*7`,
      count: COOKIE_COUNT,
    },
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

/** Shell script that applies the challenge's idePatches inside the sandbox. */
export function idePatchScript(challenge: Pick<Challenge, "id" | "readme">): string {
  return `
cat > ${PATCH_FILE} <<'JS'
${PATCH_JS}
JS
${OPENVSCODE_DIR}/node ${PATCH_FILE} '${JSON.stringify(idePatches(challenge)).replaceAll("'", "'\\''")}'
`;
}
