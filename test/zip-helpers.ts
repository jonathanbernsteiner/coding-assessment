import { crc32 } from "node:zlib";

export interface ZipFile {
  readonly name: string;
  readonly content: string | Buffer;
  /** Unix mode, 0o644 by default; 0o120777 makes a symbolic link whose content is its target. */
  readonly mode?: number;
}

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const EOCD_SIGNATURE = 0x06054b50;
const VERSION = 20;
const MADE_BY_UNIX = (3 << 8) | VERSION;
const DEFAULT_MODE = 0o644;

function localHeader(name: Buffer, data: Buffer, crc: number): Buffer {
  const header = Buffer.alloc(30);
  header.writeUInt32LE(LOCAL_SIGNATURE, 0);
  header.writeUInt16LE(VERSION, 4);
  header.writeUInt32LE(crc, 14);
  header.writeUInt32LE(data.length, 18);
  header.writeUInt32LE(data.length, 22);
  header.writeUInt16LE(name.length, 26);
  return Buffer.concat([header, name, data]);
}

function centralHeader(name: Buffer, data: Buffer, crc: number, mode: number, offset: number): Buffer {
  const header = Buffer.alloc(46);
  header.writeUInt32LE(CENTRAL_SIGNATURE, 0);
  header.writeUInt16LE(MADE_BY_UNIX, 4);
  header.writeUInt16LE(VERSION, 6);
  header.writeUInt32LE(crc, 16);
  header.writeUInt32LE(data.length, 20);
  header.writeUInt32LE(data.length, 24);
  header.writeUInt16LE(name.length, 28);
  header.writeUInt32LE((mode << 16) >>> 0, 38);
  header.writeUInt32LE(offset, 42);
  return Buffer.concat([header, name]);
}

/** The files as one zip, stored (no compression), unix attributes carrying each mode. */
export function storedZip(files: readonly ZipFile[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const data = Buffer.isBuffer(file.content) ? file.content : Buffer.from(file.content, "utf8");
    const crc = crc32(data);
    const local = localHeader(name, data, crc);
    locals.push(local);
    centrals.push(centralHeader(name, data, crc, file.mode ?? DEFAULT_MODE, offset));
    offset += local.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(EOCD_SIGNATURE, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/** A starter the size of a real one: README, a package file and a source file, under one folder. */
export function starterZip(folder: string = "my-challenge"): Buffer {
  const prefix = folder === "" ? "" : `${folder}/`;
  return storedZip([
    { name: `${prefix}README.md`, content: "# Your task (30 mins)\n\nWrite NOTES.md.\n" },
    { name: `${prefix}pyproject.toml`, content: '[project]\nname = "starter"\nversion = "0.1.0"\nrequires-python = ">=3.12"\n' },
    { name: `${prefix}app/main.py`, content: "print('hi')\n" },
    { name: `${prefix}scripts/run.sh`, content: "#!/bin/sh\necho run\n", mode: 0o755 },
  ]);
}
