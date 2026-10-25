/** The coding-assessment client's SSH config block: one marked block per alias, nothing else touched. */
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { clientPaths } from "../cli/src/paths.ts";
import { type HostEntry, markedBlocks, removeBlock, renderBlock, upsertBlock } from "../cli/src/ssh-config.ts";
import { addHost, connectedAliases, removeExpiredHosts, removeHost } from "../cli/src/ssh-config-file.ts";
import { disconnect } from "../cli/src/disconnect.ts";

const EXPIRES = new Date("2026-10-23T22:05:00.000Z");
const entry = (alias: string, expiresAt: Date = EXPIRES): HostEntry => ({
  alias,
  user: "ubuntu",
  identityFile: "/home/me/.coding-assessment/x/id_ed25519",
  knownHostsFile: "/home/me/.coding-assessment/x/known_hosts",
  proxyCommand: ["/usr/local/bin/node", "/home/me/.coding-assessment/client/main.js", "proxy", alias],
  expiresAt,
});
const USER_CONFIG = "Host *\n  User someone-else\n  ControlMaster auto\n\nHost github.com\n  IdentityFile ~/.ssh/gh\n";

/** `ssh -G` resolves a config the way ssh itself does, without connecting. */
function resolved(config: string, host: string): Record<string, string> {
  const output = execFileSync("ssh", ["-F", config, "-G", host], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  return Object.fromEntries(output.split("\n").filter(Boolean).map((line) => {
    const [key, ...rest] = line.split(" ");
    return [key ?? "", rest.join(" ")];
  }));
}

let folder = "";
afterEach(async () => {
  if (folder !== "") await rm(folder, { recursive: true, force: true });
  folder = "";
});

describe("the block text", () => {
  it("goes on top, wins over the user's Host *, and leaves every other line as it was", async () => {
    folder = await mkdtemp(join(tmpdir(), "assess-ssh-"));
    const config = join(folder, "config");
    const text = upsertBlock(USER_CONFIG, entry("assess-1a2b3c4d"));
    await writeFile(config, text);

    expect(text.endsWith(USER_CONFIG)).toBe(true);
    const ours = resolved(config, "assess-1a2b3c4d");
    expect(ours).toMatchObject({ user: "ubuntu", hostkeyalias: "assess-1a2b3c4d", stricthostkeychecking: "true", controlmaster: "false" });
    expect(ours.proxycommand).toBe('"/usr/local/bin/node" "/home/me/.coding-assessment/client/main.js" "proxy" "assess-1a2b3c4d"');
    expect(resolved(config, "github.com")).toMatchObject({ user: "someone-else", controlmaster: "auto" });
  });

  it("keeps global lines global after it, through its closing Host *", async () => {
    folder = await mkdtemp(join(tmpdir(), "assess-ssh-"));
    const config = join(folder, "config");
    await writeFile(config, upsertBlock("ServerAliveInterval 99\n", entry("assess-1a2b3c4d")));
    expect(resolved(config, "example.com").serveraliveinterval).toBe("99");
  });

  it("replaces its own block, removes it exactly, and keeps CRLF files CRLF", () => {
    const crlf = USER_CONFIG.replaceAll("\n", "\r\n");
    const once = upsertBlock(crlf, entry("assess-1a2b3c4d"));
    const twice = upsertBlock(once, entry("assess-1a2b3c4d", new Date("2026-10-24T00:00:00.000Z")));

    expect(markedBlocks(twice)).toEqual([{ alias: "assess-1a2b3c4d", expiresAt: new Date("2026-10-24T00:00:00.000Z") }]);
    expect(twice.split("\r\n").length).toBe(once.split("\r\n").length);
    expect(removeBlock(twice, "assess-1a2b3c4d")).toBe(crlf);
    expect(removeBlock(USER_CONFIG, "assess-1a2b3c4d")).toBe(USER_CONFIG);
  });

  it("escapes % and writes Windows paths with forward slashes", () => {
    const lines = renderBlock({ ...entry("assess-1a2b3c4d"), identityFile: "C:\\Users\\100%\\id", proxyCommand: ["C:\\Program Files\\nodejs\\node.exe", "main.js"] });
    expect(lines).toContain('  IdentityFile "C:/Users/100%%/id"');
    expect(lines).toContain('  ProxyCommand "C:/Program Files/nodejs/node.exe" "main.js"');
  });

  it("writes its blocks as coding-assessment and still finds and removes the ones written as coding-challenge", () => {
    const block = renderBlock(entry("assess-1a2b3c4d"));
    expect(block[0]).toBe("# >>> coding-assessment assess-1a2b3c4d expires 2026-10-23T22:05:00.000Z");
    expect(block.at(-1)).toBe("# <<< coding-assessment assess-1a2b3c4d");
    expect(block[1]).toContain('Removed by "coding-assessment disconnect"');
    const legacy = upsertBlock(USER_CONFIG, entry("assess-1a2b3c4d")).replaceAll("coding-assessment", "coding-challenge");
    expect(markedBlocks(legacy)).toEqual([{ alias: "assess-1a2b3c4d", expiresAt: EXPIRES }]);
    expect(removeBlock(legacy, "assess-1a2b3c4d")).toBe(USER_CONFIG);
  });

  it("refuses to guess when its end marker was deleted by hand", () => {
    const broken = renderBlock(entry("assess-1a2b3c4d")).slice(0, -1).join("\n");
    expect(() => removeBlock(broken, "assess-1a2b3c4d")).toThrow("no end marker");
  });
});

describe("the config file and state folder", () => {
  const pathsIn = (dir: string) => clientPaths({ CODING_ASSESSMENT_HOME: join(dir, "state"), CODING_ASSESSMENT_SSH_CONFIG: join(dir, "ssh", "config") });

  it("creates a private config, removes expired blocks only, and the state folder with the last alias", async () => {
    folder = await mkdtemp(join(tmpdir(), "assess-ssh-"));
    const paths = pathsIn(folder);
    await addHost(paths, entry("assess-aaaaaaaa", new Date("2026-10-23T20:00:00.000Z")));
    await addHost(paths, entry("assess-bbbbbbbb", new Date("2026-10-23T23:00:00.000Z")));
    await writeFile(join(folder, "marker"), "x");

    expect((await stat(paths.sshConfig)).mode & 0o777).toBe(0o600);
    expect(await removeExpiredHosts(paths, new Date("2026-10-23T21:00:00.000Z"))).toEqual(["assess-aaaaaaaa"]);
    expect(await connectedAliases(paths)).toEqual(["assess-bbbbbbbb"]);
    await removeHost(paths, "assess-bbbbbbbb");
    expect(await readFile(paths.sshConfig, "utf8")).toBe("");
    await expect(stat(paths.stateDir)).rejects.toThrow();
  });

  it("disconnect without a token removes every Coding Assessment alias and nothing else", async () => {
    folder = await mkdtemp(join(tmpdir(), "assess-ssh-"));
    const paths = pathsIn(folder);
    await addHost(paths, entry("assess-aaaaaaaa"));
    await writeFile(paths.sshConfig, `${await readFile(paths.sshConfig, "utf8")}${USER_CONFIG}`);
    await addHost(paths, entry("assess-bbbbbbbb"));

    expect(await disconnect(paths, null)).toEqual(["assess-bbbbbbbb", "assess-aaaaaaaa"]);
    expect(await readFile(paths.sshConfig, "utf8")).toBe(USER_CONFIG);
  });
});
