import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Sandbox } from "@vercel/sandbox";
import { logError } from "../log.ts";
import { runScript } from "../../workspace/run-script.ts";
import { MediaToolError, type RemoteMediaTools, toolFailure } from "./ffmpeg.ts";
import type { MediaHost, OpenedHost } from "./media-host.ts";
import { bootMediaSandbox, MEDIA_TOOLS_DIR } from "./media-sandbox.ts";

const SANDBOX_WORK_ROOT = "/tmp";
const LOCAL_COPY_PREFIX = "media-sandbox-copy-";
/**
 * Joined files go up in parts of about this size. Measured from iad1: writeFiles moves 112 MB in
 * about a second, a command's stdin only about 4 MB/s.
 */
const UPLOAD_PART_BYTES = 16 * 1024 * 1024;
const PART_DIGITS = 5;

/** Groups the parts into buffers of at least `minBytes` (the last may be smaller). */
async function* inBatches(parts: AsyncIterable<Buffer>, minBytes: number): AsyncGenerator<Buffer> {
  let batch: readonly Buffer[] = [];
  let bytes = 0;
  for await (const part of parts) {
    batch = [...batch, part];
    bytes += part.byteLength;
    if (bytes < minBytes) continue;
    yield Buffer.concat(batch);
    batch = [];
    bytes = 0;
  }
  if (batch.length > 0) yield Buffer.concat(batch);
}

/** Paths come from this module only, but a quote in one would break the shell commands below. */
function checkedPath(path: string): string {
  if (!/^[\w./-]+$/.test(path)) throw new Error(`Refusing an unusual media path: ${path}`);
  return path;
}

function remoteTools(sandbox: Sandbox): RemoteMediaTools {
  return {
    async run(tool, args) {
      const result = await sandbox.runCommand({ cmd: `${MEDIA_TOOLS_DIR}/${tool}`, args: [...args] });
      const [stdout, stderr] = await Promise.all([result.stdout(), result.stderr()]);
      if (result.exitCode !== 0) throw toolFailure(tool, stderr);
      return { stdout, stderr };
    },
  };
}

/** Runs the clip cutting in a media sandbox: files live on its disk, ffmpeg on its CPUs. */
export function createSandboxHost(sandbox: Sandbox): MediaHost {
  return {
    tools: remoteTools(sandbox),

    async makeWorkDir() {
      return (await runScript(sandbox, "Make work folder", `mktemp -d ${SANDBOX_WORK_ROOT}/walkthrough-clips-XXXXXX`)).trim();
    },

    async removeWorkDir(dir) {
      await runScript(sandbox, "Remove work folder", `rm -rf ${checkedPath(dir)}`);
    },

    async writeJoined(path, parts) {
      const target = checkedPath(path);
      let count = 0;
      for await (const batch of inBatches(parts, UPLOAD_PART_BYTES)) {
        await sandbox.writeFiles([{ path: `${target}.part-${String(count).padStart(PART_DIGITS, "0")}`, content: batch }]);
        count += 1;
      }
      // Zero padded part names sort in upload order, so the glob joins them in order.
      const join = count === 0 ? `: > ${target}` : `cat ${target}.part-* > ${target} && rm -f ${target}.part-*`;
      await runScript(sandbox, `Join ${count} parts into ${target}`, join);
    },

    async withLocalCopy(path, use) {
      const dir = await mkdtemp(join(tmpdir(), LOCAL_COPY_PREFIX));
      try {
        const local = await sandbox.downloadFile({ path }, { path: join(dir, "file") });
        if (local === null) throw new MediaToolError(`${path} is missing on the media sandbox`);
        return await use(local);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    },
  };
}

/** Boots a media sandbox for one cut. close() stops it; a failed stop is logged, the timeout ends it anyway. */
export async function openSandboxHost(snapshotId: string | undefined): Promise<OpenedHost> {
  const sandbox = await bootMediaSandbox(snapshotId);
  return {
    host: createSandboxHost(sandbox),
    async close() {
      await sandbox.stop().catch((error: unknown) => logError(`Stop media sandbox ${sandbox.name}`, error));
    },
  };
}
