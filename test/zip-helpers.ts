/** Zip helpers for the upload tests; the writer itself lives in lib/challenges/zip-writer.ts. */
import { storedZip, type ZipFile } from "../lib/challenges/zip-writer.ts";

export { storedZip, type ZipFile };

export function starterZip(folder: string = "my-challenge"): Buffer {
  const prefix = folder === "" ? "" : `${folder}/`;
  return storedZip([
    { name: `${prefix}README.md`, content: "# Your task (30 mins)\n\nWrite NOTES.md.\n" },
    { name: `${prefix}pyproject.toml`, content: '[project]\nname = "starter"\nversion = "0.1.0"\nrequires-python = ">=3.12"\n' },
    { name: `${prefix}app/main.py`, content: "print('hi')\n" },
    { name: `${prefix}scripts/run.sh`, content: "#!/bin/sh\necho run\n", mode: 0o755 },
  ]);
}
