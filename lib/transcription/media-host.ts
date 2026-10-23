/**
 * Where the clip cutting happens: the files ffmpeg reads and writes and the tools themselves.
 * The local host is this machine (dev, tests, pnpm transcribe); the sandbox host
 * (sandbox-host.ts) runs the same steps in a Vercel Sandbox, so Vercel Functions never need
 * ffmpeg, a big /tmp, or many CPUs.
 */
import { mkdtemp, open, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LocalMediaTools, MediaTools } from "./ffmpeg.ts";

const WORK_DIR_PREFIX = "walkthrough-clips-";

export interface MediaHost {
  readonly tools: MediaTools;
  /** A fresh, empty folder on the host for one cut. */
  makeWorkDir(): Promise<string>;
  removeWorkDir(dir: string): Promise<void>;
  /** Writes `parts`, in order, as one file on the host. */
  writeJoined(path: string, parts: AsyncIterable<Buffer>): Promise<void>;
  /** Hands a file of the host to `use` as a path on this machine (to upload it). */
  withLocalCopy<T>(path: string, use: (localPath: string) => Promise<T>): Promise<T>;
}

/** A host for the length of one cut; close() releases it (stops the sandbox). */
export interface OpenedHost {
  readonly host: MediaHost;
  close(): Promise<void>;
}

export function createLocalHost(tools: LocalMediaTools): MediaHost {
  return {
    tools,
    makeWorkDir: () => mkdtemp(join(tmpdir(), WORK_DIR_PREFIX)),
    removeWorkDir: (dir) => rm(dir, { recursive: true, force: true }),
    async writeJoined(path, parts) {
      const file = await open(path, "w");
      try {
        for await (const part of parts) await file.write(part);
      } finally {
        await file.close();
      }
    },
    withLocalCopy: (path, use) => use(path),
  };
}
