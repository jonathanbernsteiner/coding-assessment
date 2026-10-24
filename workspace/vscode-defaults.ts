/**
 * Server-side default settings for the browser editor. OpenVSCode Server has no option for them,
 * and its Machine settings reach the browser a second after the first paint (VS Code's chat panel
 * flashed up). The web workbench applies `configurationDefaults` from its construction options
 * before the first layout, so the install adds them to the options workbench.js parses. The spot
 * is found by its error message; the install fails if a new OPENVSCODE_VERSION moved it.
 */
import { OPENVSCODE_DIR } from "./config.ts";

/**
 * No built-in chat in the browser editor: VS Code's "Build with Agent" panel and its title
 * bar button stay hidden. The "Do you trust the authors" prompt stays. On first load
 * the folder's README (the task) opens rendered instead of the Welcome tab: VS Code
 * honours "readme" only as a default or user setting, which configurationDefaults is.
 */
export const OPENVSCODE_DEFAULT_SETTINGS = {
  "chat.disableAIFeatures": true,
  "workbench.secondarySideBar.defaultVisibility": "hidden",
  "workbench.startupEditor": "readme",
} as const;

const WORKBENCH_JS = `${OPENVSCODE_DIR}/out/vs/code/browser/workbench/workbench.js`;
const PATCH_FILE = "/tmp/openvscode-defaults.cjs";

/** `const t=JSON.parse(e)` right after the check for the workbench's configuration element. */
export const OPTIONS_ANCHOR = /(throw new Error\("Missing web configuration element"\);const \w+=)JSON\.parse\((\w+)\)/;

const replacement = (settings: object) => `$1{...JSON.parse($2),configurationDefaults:${JSON.stringify(settings)}}`;

/** workbench.js with the settings as configuration defaults; throws when the spot is not there. Pure. */
export function withDefaultSettings(workbenchJs: string, settings: object = OPENVSCODE_DEFAULT_SETTINGS): string {
  if (!OPTIONS_ANCHOR.test(workbenchJs)) throw new Error("workbench.js: the web configuration parse was not found");
  return workbenchJs.replace(OPTIONS_ANCHOR, replacement(settings));
}

/** The same patch in the sandbox, run with OpenVSCode's own node. */
const PATCH_JS = `
const fs = require("fs");
const file = ${JSON.stringify(WORKBENCH_JS)};
const anchor = new RegExp(${JSON.stringify(OPTIONS_ANCHOR.source)});
const source = fs.readFileSync(file, "utf8");
if (!anchor.test(source)) { console.error("workbench.js: the web configuration parse was not found"); process.exit(1); }
fs.writeFileSync(file, source.replace(anchor, ${JSON.stringify(replacement(OPENVSCODE_DEFAULT_SETTINGS))}));
`;

export const DEFAULT_SETTINGS_SCRIPT = `
cat > ${PATCH_FILE} <<'JS'
${PATCH_JS}
JS
${OPENVSCODE_DIR}/node ${PATCH_FILE}
grep -q 'configurationDefaults:{"chat.disableAIFeatures"' ${WORKBENCH_JS}
`;
