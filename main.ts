// news-image-20261203 entry — Node 22, standard library only.
//
// The poster is the entry.png sitting beside this file. This program hands
// it to the grader by copying it into the output folder, making that folder
// first when it does not exist yet. Outside the grader, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// After the copy, a small local check reads the picture's first bytes and
// reports on stderr any gate limit it breaks (1 MiB, 1024x1024). The gate
// itself still has the last word; this only surfaces a breach early.

import { copyFileSync, mkdirSync } from "node:fs";
import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import { join } from "node:path";

const picture = new URL("./entry.png", import.meta.url);
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(outDir, { recursive: true });
copyFileSync(picture, join(outDir, "entry.png"));

for (const note of gateNotes(picture)) console.error(note);

// ---- local gate mirror -------------------------------------------------
//
// gateNotes reads the picture's leading bytes and returns one line per
// limit the picture breaks: past the byte cap, past the pixel cap, or not
// a PNG or JPEG whose size can be read at all. An empty list means the
// picture fits every limit this mirror knows; the real gate checks the
// whole file besides, so passing here is a smoke test, not a promise.

function gateNotes(file: URL): string[] {
  const fd = openSync(file, "r");
  let bytes: number;
  let head: Buffer;
  try {
    bytes = fstatSync(fd).size;
    head = Buffer.alloc(Math.min(bytes, 4 * 1024 * 1024));
    head = head.subarray(0, readSync(fd, head, 0, head.length, 0));
  } finally {
    closeSync(fd);
  }
  const name = file.pathname.slice(file.pathname.lastIndexOf("/") + 1);
  const size = pictureSize(head);
  const problems: string[] = [];
  const pretty = (v: number): string => v.toLocaleString("en-US");
  if (bytes > 1048576) {
    problems.push(
      `picture cap: ${name} is ${pretty(bytes)} bytes (max ${pretty(1048576)})`,
    );
  }
  if (size === null) {
    problems.push(
      `picture: ${name} is neither a PNG nor a JPEG whose size can be read`,
    );
  } else if (size.width > 1024 || size.height > 1024) {
    problems.push(
      `picture cap: ${name} is ${size.width}x${size.height} pixels (max 1024x1024)`,
    );
  } else if (size.width < 1 || size.height < 1) {
    problems.push(
      `picture cap: ${name} is ${size.width}x${size.height} pixels (min 1x1)`,
    );
  }
  if (problems.length === 0) return [];
  const facts =
    size === null
      ? `${pretty(bytes)} bytes`
      : `${pretty(bytes)} bytes, ${size.width}x${size.height} pixels`;
  return [
    `main.ts: copied ${name} (${facts}), but the gate refuses it ` +
      `(${problems.length === 1 ? "1 reason" : `${problems.length} reasons`}):`,
    ...problems.map((line) => `  ${line}`),
  ];
}

// Width and height from a PNG's IHDR chunk or a JPEG's first frame header;
// null when the bytes are neither.
function pictureSize(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (at: number): number => (b[at]! << 8) | b[at + 1]!;
  const u32 = (at: number): number =>
    ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (
    b.length >= 24 &&
    pngMagic.every((v, i) => b[i] === v) &&
    String.fromCharCode(...b.subarray(12, 16)) === "IHDR"
  ) {
    return { width: u32(16), height: u32(20) };
  }
  if (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) {
    return null;
  }
  // JPEG: walk segments until the first frame header (SOF0–SOF15, skipping
  // DHT, JPG and DAC markers).
  let at = 2;
  while (at + 9 <= b.length && b[at] === 0xff) {
    const marker = b[at + 1]!;
    if (marker === 0xff) at += 1;
    else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) at += 2;
    else if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
      return { width: u16(at + 7), height: u16(at + 5) };
    else if (marker === 0xd9 || marker === 0xda) return null;
    else at += 2 + u16(at + 2);
  }
  return null;
}
