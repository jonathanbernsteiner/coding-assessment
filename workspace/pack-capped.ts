/**
 * The bash that packs a folder (the repo) or a set of paths (the AI tools' sessions) into a tar.gz
 * with a size cap: files above a per-file limit are left out, the
 * limit drops until the tar fits, and a note inside the archive names what was left out. A big file
 * never fails the submit and never reaches the server. Runs with GNU tar in the workspace and with
 * bsdtar on a Mac (the tests run it). Pure: strings only.
 */
import { MAX_SKIPPED_LISTED } from "../lib/submission/limits.ts";

export interface PackSource {
  /** The folder the paths are relative to; their names inside the archive start there. */
  readonly dir: string;
  /** Files or folders to pack; missing ones are skipped. */
  readonly paths: readonly string[];
}

export interface CappedPack {
  readonly sources: readonly PackSource[];
  /** Where the .tar.gz is written. */
  readonly out: string;
  /** Folder names never packed, wherever they are (a venv, node_modules). */
  readonly prune?: readonly string[];
  /** Per-file limits in bytes, tried in turn until the tar fits. */
  readonly fileLimits: readonly number[];
  /** The tar, unpacked, at most. */
  readonly maxTarBytes: number;
  /** The note's path inside the archive. */
  readonly notePath: string;
  /** Extra tar flags (--ignore-failed-read for files a running tool still writes). */
  readonly tarFlags?: readonly string[];
}

export interface PackSummary {
  /** The per-file limit the tar fit with; null when even the smallest one did not fit and only the note was packed. */
  readonly fileLimit: number | null;
  readonly skipped: number;
}

const SUMMARY_MARKER = "assess-pack:";
const SUMMARY = /assess-pack: limit=(\d+|none) skipped=(\d+)/;
const KIB = 1024;

/** One shell word, single quoted. */
export const shellQuote = (word: string): string => `'${word.replaceAll("'", "'\\''")}'`;

function pruneExpression(names: readonly string[]): string {
  if (names.length === 0) return "";
  return `\\( ${names.map((name) => `-name ${shellQuote(name)}`).join(" -o ")} \\) -prune -o`;
}

/** Lists, for one source, what fits under "$limit" (NUL separated) and appends what does not to the skipped list. */
function listing(source: PackSource, index: number, prune: string): string {
  return `
  ( cd ${shellQuote(source.dir)} 2>/dev/null || exit 0
    for p in ${source.paths.map(shellQuote).join(" ")}; do
      [ -e "$p" ] || [ -L "$p" ] || continue
      find "$p" ${prune} \\( -type d -o -type l -o \\( -type f -size -$(( limit + 1 ))c \\) \\) -print0 2>/dev/null || true
      find "$p" ${prune} -type f -size +"$limit"c -print 2>/dev/null >> "$work/skipped" || true
    done ) > "$work/list${index}"`;
}

/** Appends one source's listed paths to the tar; tar's exit 1 is a file that changed while read, the archive is fine. */
function appending(source: PackSource, index: number, tarFlags: string): string {
  return `
  ( cd ${shellQuote(source.dir)} 2>/dev/null || exit 0
    tar ${tarFlags} --null --no-recursion -rf "$tarfile" -T "$work/list${index}" || [ $? -eq 1 ] )`;
}

/** The script: prints one summary line (packedSummary reads it). */
export function cappedPackScript(spec: CappedPack): string {
  const prune = pruneExpression(spec.prune ?? []);
  const tarFlags = (spec.tarFlags ?? []).join(" ");
  const note = shellQuote(spec.notePath);
  const smallest = Math.min(...spec.fileLimits);
  return `
work=$(mktemp -d)
tarfile="$work/pack.tar"
packed=''
size=0
for limit in ${spec.fileLimits.join(" ")}; do
  : > "$work/skipped"${spec.sources.map((source, index) => listing(source, index, prune)).join("")}
  rm -f "$tarfile"
  tar -cf "$tarfile" -T /dev/null${spec.sources.map((source, index) => appending(source, index, tarFlags)).join("")}
  size=$(( $(wc -c < "$tarfile") ))
  if [ "$size" -le ${spec.maxTarBytes} ]; then packed=$limit; break; fi
done
skipped=$(( $(wc -l < "$work/skipped") ))
message=''
if [ -z "$packed" ]; then
  rm -f "$tarfile"
  tar -cf "$tarfile" -T /dev/null
  message="Nothing was packed: even without its files larger than $(( ${smallest} / ${KIB} )) KB this holds more than $(( ${spec.maxTarBytes} / ${KIB} )) KB."
elif [ "$skipped" -gt 0 ]; then
  message="Left out of this archive: $skipped files larger than $(( packed / ${KIB} )) KB each (the archive keeps at most $(( ${spec.maxTarBytes} / ${KIB} )) KB). The first ${MAX_SKIPPED_LISTED}:"
fi
if [ -n "$message" ]; then
  mkdir -p "$work/note/$(dirname ${note})"
  { printf '%s\\n\\n' "$message"; [ -n "$packed" ] && head -n ${MAX_SKIPPED_LISTED} "$work/skipped"; true; } > "$work/note/"${note}
  ( cd "$work/note" && tar -rf "$tarfile" ${note} )
fi
gzip -c "$tarfile" > ${shellQuote(spec.out)}
rm -rf "$work"
echo "${SUMMARY_MARKER} limit=\${packed:-none} skipped=$skipped"
`;
}

/** What the script printed about the pack; null when it printed no summary. */
export function packedSummary(stdout: string): PackSummary | null {
  const match = SUMMARY.exec(stdout);
  if (match === null) return null;
  return { fileLimit: match[1] === "none" || match[1] === undefined ? null : Number(match[1]), skipped: Number(match[2] ?? 0) };
}
