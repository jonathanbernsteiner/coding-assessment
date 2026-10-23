/**
 * The Vercel Sandbox that cuts answer clips when the app is hosted: plenty of CPU and disk for
 * ffmpeg, while the Vercel Function only orchestrates. ffmpeg comes from a pinned static build
 * (checked by SHA-256), installed at boot or baked into a snapshot (pnpm snapshots).
 */
import { Sandbox } from "@vercel/sandbox";
import { SANDBOX_IMAGE } from "../../workspace/config.ts";
import { runScript } from "../../workspace/run-script.ts";
import { stopAfterFailure } from "../../workspace/sandbox.ts";

const MINUTE_MS = 60_000;
/** ffmpeg decodes and encodes with every core it gets; each vCPU comes with 2 GB of memory. */
export const MEDIA_SANDBOX_VCPUS = 8;
/**
 * A media sandbox stops itself after this, whatever happens. Just above the 800 s limit of the
 * function that drives it, so a sandbox whose function was cut off never runs on for long.
 */
export const MEDIA_SANDBOX_TIMEOUT_MS = 15 * MINUTE_MS;
export const MEDIA_TOOLS_DIR = "/vercel/sandbox/media-tools";

const FFMPEG_STATIC_RELEASE = "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1";
/** ffmpeg 6.1.1 static builds for linux x64 (libx264, libmp3lame, libvpx), hashes of the .gz files. */
const BINARIES = [
  { name: "ffmpeg", sha256: "bfe8a8fc511530457b528c48d77b5737527b504a3797a9bc4866aeca69c2dffa" },
  { name: "ffprobe", sha256: "25d9b6ccb05e3d9de9e04e31e2506d8dd7f9f0418981965ac6df12e8d3afd067" },
] as const;

const installBinary = ({ name, sha256 }: (typeof BINARIES)[number]) => `
curl -fsSL --retry 3 -o ${name}.gz ${FFMPEG_STATIC_RELEASE}/${name}-linux-x64.gz
echo "${sha256}  ${name}.gz" | sha256sum -c --quiet -
gunzip -f ${name}.gz
chmod +x ${name}`;

const INSTALL_SCRIPT = `
mkdir -p ${MEDIA_TOOLS_DIR}
cd ${MEDIA_TOOLS_DIR}
${BINARIES.map(installBinary).join("\n")}
encoders="$(./ffmpeg -hide_banner -encoders)"
grep -q libx264 <<<"$encoders"
grep -q libmp3lame <<<"$encoders"
`;

function sandboxOptions(timeoutMs: number) {
  return { resources: { vcpus: MEDIA_SANDBOX_VCPUS }, timeout: timeoutMs, persistent: false };
}

async function installTools(sandbox: Sandbox): Promise<void> {
  await runScript(sandbox, "Install ffmpeg", INSTALL_SCRIPT);
}

/** A running media sandbox with ffmpeg and ffprobe in MEDIA_TOOLS_DIR. The caller stops it. */
export async function bootMediaSandbox(snapshotId: string | undefined): Promise<Sandbox> {
  const options = sandboxOptions(MEDIA_SANDBOX_TIMEOUT_MS);
  const sandbox = snapshotId === undefined
    ? await Sandbox.create({ ...options, image: SANDBOX_IMAGE })
    : await Sandbox.create({ ...options, source: { type: "snapshot", snapshotId } });
  if (snapshotId !== undefined) return sandbox;
  try {
    await installTools(sandbox);
    return sandbox;
  } catch (error: unknown) {
    return stopAfterFailure(sandbox, error);
  }
}

/** Builds a media sandbox and snapshots it without expiry. The sandbox stops with the snapshot. */
export async function prepareMediaSnapshot(): Promise<string> {
  const sandbox = await bootMediaSandbox(undefined);
  try {
    return (await sandbox.snapshot({ expiration: 0 })).snapshotId;
  } catch (error: unknown) {
    return stopAfterFailure(sandbox, error);
  }
}
