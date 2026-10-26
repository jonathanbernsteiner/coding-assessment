/**
 * A QR code (ISO/IEC 18004) for the two-factor setup link, so no dependency is needed for one
 * picture: byte mode, error correction level M, the smallest version that fits, the mask with the
 * lowest penalty. Follows Project Nayuki's reference encoder (MIT). Pure: runs on the server.
 */

/** Error correction codewords per block and number of blocks at level M, by version (index 0 unused). */
const ECC_PER_BLOCK = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
const BLOCKS = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];
const MAX_VERSION = 40;
/** Level M's two format bits. */
const FORMAT_BITS_M = 0;
const BYTE_MODE = 0b0100;
const PAD_BYTES = [0xec, 0x11];
const GF_POLY = 0x11d;
const MASKS = [0, 1, 2, 3, 4, 5, 6, 7] as const;
const FINDER_LIKE = [true, false, true, true, true, false, true];

export type QrMatrix = readonly (readonly boolean[])[];

const bitOf = (value: number, index: number) => ((value >>> index) & 1) !== 0;

function rawDataModules(version: number): number {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const aligns = Math.floor(version / 7) + 2;
    result -= (25 * aligns - 10) * aligns - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

const at = (table: readonly number[], version: number) => table[version] ?? 0;
const dataCodewords = (version: number) => Math.floor(rawDataModules(version) / 8) - at(ECC_PER_BLOCK, version) * at(BLOCKS, version);
const countBits = (version: number) => (version <= 9 ? 8 : 16);

function versionFor(byteCount: number): number {
  for (let version = 1; version <= MAX_VERSION; version += 1) {
    if (4 + countBits(version) + byteCount * 8 <= dataCodewords(version) * 8) return version;
  }
  throw new Error("Too much text for a QR code");
}

/** Mode, count, the bytes, the terminator and the pad bytes, as codewords. */
function dataBytes(bytes: Uint8Array, version: number): number[] {
  const bits: boolean[] = [];
  const append = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push(bitOf(value, i));
  };
  append(BYTE_MODE, 4);
  append(bytes.length, countBits(version));
  bytes.forEach((byte) => append(byte, 8));
  const capacity = dataCodewords(version) * 8;
  append(0, Math.min(4, capacity - bits.length));
  append(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0; bits.length < capacity; pad += 1) append(PAD_BYTES[pad % 2] ?? 0, 8);
  return Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((byte, bit) => (byte << 1) | (bit ? 1 : 0), 0));
}

function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * GF_POLY);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function rsDivisor(degree: number): number[] {
  const result: number[] = Array.from({ length: degree }, (_, i) => (i === degree - 1 ? 1 : 0));
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < degree; j += 1) {
      result[j] = gfMultiply(result[j] ?? 0, root) ^ (j + 1 < degree ? (result[j + 1] ?? 0) : 0);
    }
    root = gfMultiply(root, 2);
  }
  return result;
}

function rsRemainder(data: readonly number[], divisor: readonly number[]): number[] {
  let result = divisor.map(() => 0);
  for (const byte of data) {
    const factor = byte ^ (result[0] ?? 0);
    result = [...result.slice(1), 0].map((value, i) => value ^ gfMultiply(divisor[i] ?? 0, factor));
  }
  return result;
}

/** Splits the data into blocks, adds each block's error correction and interleaves them. */
function withErrorCorrection(data: readonly number[], version: number): number[] {
  const blockCount = at(BLOCKS, version);
  const eccLength = at(ECC_PER_BLOCK, version);
  const raw = Math.floor(rawDataModules(version) / 8);
  const shortBlocks = blockCount - (raw % blockCount);
  const shortLength = Math.floor(raw / blockCount);
  const divisor = rsDivisor(eccLength);
  const blocks: number[][] = [];
  for (let i = 0, offset = 0; i < blockCount; i += 1) {
    const chunk = data.slice(offset, offset + shortLength - eccLength + (i < shortBlocks ? 0 : 1));
    offset += chunk.length;
    blocks.push([...chunk, ...(i < shortBlocks ? [0] : []), ...rsRemainder(chunk, divisor)]);
  }
  const result: number[] = [];
  for (let i = 0; i < shortLength + 1; i += 1) {
    blocks.forEach((block, j) => {
      if (i !== shortLength - eccLength || j >= shortBlocks) result.push(block[i] ?? 0);
    });
  }
  return result;
}

interface Grid {
  readonly size: number;
  readonly dark: boolean[][];
  readonly fixed: boolean[][];
}

const setFixed = (grid: Grid, x: number, y: number, isDark: boolean) => {
  const darkRow = grid.dark[y];
  const fixedRow = grid.fixed[y];
  if (darkRow === undefined || fixedRow === undefined || x < 0 || x >= grid.size) return;
  darkRow[x] = isDark;
  fixedRow[x] = true;
};

function alignmentPositions(version: number, size: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = Math.floor((version * 8 + count * 3 + 5) / (count * 4 - 4)) * 2;
  const result = [6];
  for (let pos = size - 7; result.length < count; pos -= step) result.splice(1, 0, pos);
  return result;
}

function drawFormatBits(grid: Grid, mask: number): void {
  const data = (FORMAT_BITS_M << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;
  const { size } = grid;
  for (let i = 0; i <= 5; i += 1) setFixed(grid, 8, i, bitOf(bits, i));
  setFixed(grid, 8, 7, bitOf(bits, 6));
  setFixed(grid, 8, 8, bitOf(bits, 7));
  setFixed(grid, 7, 8, bitOf(bits, 8));
  for (let i = 9; i < 15; i += 1) setFixed(grid, 14 - i, 8, bitOf(bits, i));
  for (let i = 0; i < 8; i += 1) setFixed(grid, size - 1 - i, 8, bitOf(bits, i));
  for (let i = 8; i < 15; i += 1) setFixed(grid, 8, size - 15 + i, bitOf(bits, i));
  setFixed(grid, 8, size - 8, true);
}

function drawVersion(grid: Grid, version: number): void {
  if (version < 7) return;
  let rem = version;
  for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  const bits = (version << 12) | rem;
  for (let i = 0; i < 18; i += 1) {
    const a = grid.size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    setFixed(grid, a, b, bitOf(bits, i));
    setFixed(grid, b, a, bitOf(bits, i));
  }
}

function drawFunctionPatterns(grid: Grid, version: number): void {
  const { size } = grid;
  for (let i = 0; i < size; i += 1) {
    setFixed(grid, 6, i, i % 2 === 0);
    setFixed(grid, i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        if (cy + dy >= 0 && cy + dy < size) setFixed(grid, cx + dx, cy + dy, distance !== 2 && distance !== 4);
      }
    }
  }
  const positions = alignmentPositions(version, size);
  const last = positions.length - 1;
  positions.forEach((y, i) =>
    positions.forEach((x, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) setFixed(grid, x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }),
  );
  drawFormatBits(grid, 0);
  drawVersion(grid, version);
}

function drawCodewords(grid: Grid, codewords: readonly number[]): void {
  const { size } = grid;
  let index = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const isUpward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const y = isUpward ? size - 1 - vert : vert;
        const darkRow = grid.dark[y];
        if (darkRow === undefined || grid.fixed[y]?.[x] === true || index >= codewords.length * 8) continue;
        darkRow[x] = bitOf(codewords[index >>> 3] ?? 0, 7 - (index & 7));
        index += 1;
      }
    }
  }
}

function maskHits(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

function masked(grid: Grid, mask: number): Grid {
  const dark = grid.dark.map((row, y) => row.map((isDark, x) => (grid.fixed[y]?.[x] !== true && maskHits(mask, x, y) ? !isDark : isDark)));
  const result: Grid = { size: grid.size, dark, fixed: grid.fixed.map((row) => [...row]) };
  drawFormatBits(result, mask);
  return result;
}

/** Runs of five or more, finder-like patterns: scored on one row or column. */
function lineScore(line: readonly boolean[]): number {
  let score = 0;
  let run = 1;
  for (let i = 1; i <= line.length; i += 1) {
    if (i < line.length && line[i] === line[i - 1]) run += 1;
    else {
      if (run >= 5) score += run - 2;
      run = 1;
    }
  }
  for (let i = 0; i + FINDER_LIKE.length <= line.length; i += 1) {
    if (!FINDER_LIKE.every((value, k) => line[i + k] === value)) continue;
    const before = line.slice(Math.max(0, i - 4), i);
    const after = line.slice(i + FINDER_LIKE.length, i + FINDER_LIKE.length + 4);
    if ((before.length === 4 && before.every((v) => !v)) || (after.length === 4 && after.every((v) => !v))) score += 40;
  }
  return score;
}

function penalty({ size, dark }: Grid): number {
  const columns = dark.map((_, x) => dark.map((row) => row[x] ?? false));
  let score = [...dark, ...columns].reduce((sum, line) => sum + lineScore(line), 0);
  for (let y = 0; y < size - 1; y += 1) {
    for (let x = 0; x < size - 1; x += 1) {
      const color = dark[y]?.[x];
      if (color === dark[y]?.[x + 1] && color === dark[y + 1]?.[x] && color === dark[y + 1]?.[x + 1]) score += 3;
    }
  }
  const darkCount = dark.flat().filter(Boolean).length;
  const total = size * size;
  return score + (Math.ceil(Math.abs(darkCount * 20 - total * 10) / total) - 1) * 10;
}

/** The modules of the QR code for `text`, row by row, true for dark; no quiet zone. */
export function qrMatrix(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  const version = versionFor(bytes.length);
  const size = version * 4 + 17;
  const grid: Grid = { size, dark: Array.from({ length: size }, () => Array<boolean>(size).fill(false)), fixed: Array.from({ length: size }, () => Array<boolean>(size).fill(false)) };
  drawFunctionPatterns(grid, version);
  drawCodewords(grid, withErrorCorrection(dataBytes(bytes, version), version));
  const scored = MASKS.map((mask) => {
    const candidate = masked(grid, mask);
    return { candidate, score: penalty(candidate) };
  });
  const best = scored.reduce((winner, next) => (next.score < winner.score ? next : winner));
  return best.candidate.dark;
}

/** One SVG path for the dark modules, offset by the quiet zone: "M4 4h1v1h-1z…". */
/** Four white modules around the code, as the QR standard asks. */
const QR_QUIET_ZONE = 4;

/** The QR code of `text` as the client draws it: one SVG path with its quiet zone, and the square it fills. */
export interface QrView {
  readonly size: number;
  readonly path: string;
}

export function qrView(text: string): QrView {
  const matrix = qrMatrix(text);
  return { size: matrix.length + QR_QUIET_ZONE * 2, path: qrPath(matrix, QR_QUIET_ZONE) };
}

export function qrPath(matrix: QrMatrix, quietZone: number): string {
  return matrix.flatMap((row, y) => row.flatMap((isDark, x) => (isDark ? [`M${x + quietZone} ${y + quietZone}h1v1h-1z`] : []))).join("");
}
