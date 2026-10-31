/** The coding-assessment client: arguments, keys, and the commands the workspace page shows. */
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseArgs } from "../cli/src/args.ts";
import { CLIENT_NAME, DEFAULT_SERVER } from "../cli/src/constants.ts";
import { openArguments } from "../cli/src/editor-open.ts";
import { generateSshKeyPair } from "../cli/src/keys.ts";
import { aliasFor } from "../cli/src/paths.ts";
import { CLIENT_DEFAULT_SERVER, CLIENT_PACKAGE, CLIENT_TARBALL_PATH, clientSourceFor, connectCommand, detectOs } from "../lib/editor-commands.ts";

const TOKEN = "0123456789abcdef".repeat(4);

describe("arguments", () => {
  it("reads connect with its defaults and options", () => {
    expect(parseArgs(["connect", TOKEN])).toEqual({ kind: "connect", token: TOKEN, ide: "vscode", server: DEFAULT_SERVER });
    expect(parseArgs(["connect", TOKEN, "--ide", "cursor", "--server=http://localhost:3000/c/x"])).toEqual({
      kind: "connect", token: TOKEN, ide: "cursor", server: "http://localhost:3000",
    });
    expect(parseArgs(["disconnect"])).toEqual({ kind: "disconnect", token: null });
    expect(parseArgs(["--help"])).toEqual({ kind: "help" });
  });

  it("explains every mistake", () => {
    expect(() => parseArgs(["connect", "abc"])).toThrow("not a valid token");
    expect(() => parseArgs(["connect", TOKEN, "--ide", "vim"])).toThrow("--ide must be one of vscode, cursor, ssh");
    expect(() => parseArgs(["connect", TOKEN, "--server", "ftp://x"])).toThrow("--server must be an http(s) URL");
    expect(() => parseArgs(["connect", TOKEN, "--skills"])).toThrow("--skills needs a value");
    expect(() => parseArgs(["connect", TOKEN, "--watch", "yes"])).toThrow("Unknown option --watch");
    expect(() => parseArgs(["proxy", "github.com"])).toThrow("Not a coding-assessment alias");
    expect(() => parseArgs(["upload"])).toThrow('Unknown command "upload"');
  });
});

describe("keys", () => {
  it("writes a private key OpenSSH reads back to the same public key", async () => {
    const folder = await mkdtemp(join(tmpdir(), "assess-key-"));
    try {
      const keys = generateSshKeyPair("assess-01234567");
      const file = join(folder, "id_ed25519");
      await writeFile(file, keys.privateKey, { mode: 0o600 });
      const derived = execFileSync("ssh-keygen", ["-y", "-f", file], { encoding: "utf8" }).trim();
      expect(derived.split(" ").slice(0, 2).join(" ")).toBe(keys.publicKey);
      expect(generateSshKeyPair("x").publicKey).not.toBe(keys.publicKey);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
});

describe("what the page and the client show", () => {
  it("builds the one npx connect command: the default server, --server elsewhere", () => {
    const production = clientSourceFor(CLIENT_DEFAULT_SERVER);
    expect(connectCommand(production, TOKEN, "vscode")).toBe(`npx -y ${CLIENT_DEFAULT_SERVER}/coding-assessment.tgz connect ${TOKEN} --ide vscode`);
    expect(connectCommand(clientSourceFor("http://localhost:3000"), TOKEN, "ssh")).toBe(
      `npx -y http://localhost:3000/coding-assessment.tgz connect ${TOKEN} --ide ssh --server http://localhost:3000`,
    );
    expect(CLIENT_DEFAULT_SERVER).toBe(DEFAULT_SERVER);
  });

  it("writes the line the way each OS's shell runs npx: the .cmd shim on Windows, npx on macOS and Linux", () => {
    const production = clientSourceFor(CLIENT_DEFAULT_SERVER);
    expect(connectCommand(production, TOKEN, "cursor", "windows")).toBe(`npx.cmd -y ${CLIENT_DEFAULT_SERVER}/coding-assessment.tgz connect ${TOKEN} --ide cursor`);
    expect(connectCommand(production, TOKEN, "cursor", "linux")).toBe(connectCommand(production, TOKEN, "cursor", "macos"));
    expect(connectCommand(clientSourceFor("http://localhost:3000"), TOKEN, "ssh", "linux")).toBe(
      `npx -y http://localhost:3000/coding-assessment.tgz connect ${TOKEN} --ide ssh --server http://localhost:3000`,
    );
  });

  it("packs one bin named like the package, the one npx runs", async () => {
    const manifest = JSON.parse(await readFile(join("cli", "package.json"), "utf8")) as { readonly name: string; readonly bin: Readonly<Record<string, string>> };
    expect(Object.keys(manifest.bin)).toEqual([CLIENT_PACKAGE]);
    expect([manifest.name, CLIENT_PACKAGE, CLIENT_NAME]).toEqual(["coding-assessment", "coding-assessment", "coding-assessment"]);
    expect(CLIENT_TARBALL_PATH).toBe("/coding-assessment.tgz");
  });

  it("opens the editors on the repo folder and its README in one new window over the invite's SSH alias", () => {
    const alias = aliasFor(TOKEN);
    expect(alias).toBe("assess-01234567");
    const readme = "/vercel/sandbox/library-loans/README.md";
    expect(openArguments({ alias, dir: "/vercel/sandbox/library-loans", readme })).toEqual(["--new-window", "--remote", "ssh-remote+assess-01234567", "/vercel/sandbox/library-loans", readme]);
    expect(openArguments({ alias, dir: "/vercel/sandbox/library-loans", readme: null })).toEqual(["--new-window", "--remote", "ssh-remote+assess-01234567", "/vercel/sandbox/library-loans"]);
  });

  it("guesses the OS from the browser, macOS when unsure", () => {
    expect(detectOs("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("windows");
    expect(detectOs("Mozilla/5.0 (X11; Linux x86_64)")).toBe("linux");
    expect(detectOs("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBe("macos");
    expect(detectOs("")).toBe("macos");
  });
});
