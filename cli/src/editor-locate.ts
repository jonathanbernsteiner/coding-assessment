import { constants } from "node:fs";
import { access, readdir, stat } from "node:fs/promises";
import { posix, win32 } from "node:path";
import { appImageDirs, CURSOR_APPIMAGE, type DesktopIde, EDITORS, type HostInfo, installLocations } from "./editors.ts";

/** The editor's command line program, found on this machine. */
export interface EditorCli {
  readonly path: string;
  /** A Cursor AppImage is the editor itself: it opens folders but cannot list or install extensions. */
  readonly isAppImage: boolean;
}

/** The two file system questions the search asks; a fake in tests. */
export interface FileProbe {
  readonly isExecutable: (path: string) => Promise<boolean>;
  /** The names in a folder; empty when it does not exist. */
  readonly listDir: (path: string) => Promise<readonly string[]>;
}

export interface LocateContext extends HostInfo {
  readonly probe: FileProbe;
}

function pathCandidates(ide: DesktopIde, host: HostInfo): readonly string[] {
  const { delimiter, join } = host.platform === "win32" ? win32 : posix;
  const name = host.platform === "win32" ? `${EDITORS[ide].command}.cmd` : EDITORS[ide].command;
  const dirs = (host.env.PATH ?? host.env.Path ?? "").split(delimiter).filter((dir) => dir !== "");
  return dirs.map((dir) => join(dir, name));
}

/** The first path, in the given order, that is an executable file. */
async function firstExecutable(paths: readonly string[], probe: FileProbe): Promise<string | null> {
  const found = await Promise.all(paths.map((path) => probe.isExecutable(path)));
  return paths[found.indexOf(true)] ?? null;
}

const byNewestName = (a: string, b: string): number => b.localeCompare(a, "en", { numeric: true });

async function findCursorAppImage(context: LocateContext): Promise<string | null> {
  const listed = await Promise.all(
    appImageDirs(context.home).map(async (dir) =>
      (await context.probe.listDir(dir)).filter((name) => CURSOR_APPIMAGE.test(name)).toSorted(byNewestName).map((name) => posix.join(dir, name)),
    ),
  );
  return firstExecutable(listed.flat(), context.probe);
}

/** Finds the editor's CLI before asking what it is: PATH first, then the places its installer puts it. */
export async function locateEditor(ide: DesktopIde, context: LocateContext): Promise<EditorCli | null> {
  const cli = await firstExecutable([...pathCandidates(ide, context), ...installLocations(ide, context)], context.probe);
  if (cli !== null) return { path: cli, isAppImage: false };
  if (ide !== "cursor" || context.platform !== "linux") return null;
  const appImage = await findCursorAppImage(context);
  return appImage === null ? null : { path: appImage, isAppImage: true };
}

/** The real file system: a regular file, executable on macOS and Linux (Windows has no execute bit). */
export function nodeProbe(platform: NodeJS.Platform): FileProbe {
  return {
    isExecutable: async (path) => {
      const isFile = await stat(path).then((info) => info.isFile(), () => false);
      if (!isFile || platform === "win32") return isFile;
      return access(path, constants.X_OK).then(() => true, () => false);
    },
    listDir: (path) => readdir(path).catch(() => []),
  };
}
