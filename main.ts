// News-image entry hand-in (round 3).
// Copies the rendered poster into the harness output directory and refuses
// to hand in anything that breaks the competition gate: the file must be a
// whole PNG or JPEG, at most 1 MiB, and at most 1024 by 1024 pixels.
// Diagnostics go to stderr so stdout stays clean for the harness.

import { copyFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const MAX_BYTES = 1048576;
const MAX_SIDE = 1024;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);

function fail(message: string): never {
  console.error(`refusing to hand in entry: ${message}`);
  process.exit(1);
}

// Read PNG width/height from the IHDR chunk (big-endian, bytes 16..23).
function pngSize(buf: Buffer): { width: number; height: number } {
  if (buf.length < 24) fail("PNG file is too short to hold an IHDR chunk");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

// Walk JPEG markers until a start-of-frame block gives the dimensions.
function jpgSize(buf: Buffer): { width: number; height: number } {
  let pos = 2;
  while (pos + 9 < buf.length) {
    if (buf[pos] !== 0xff) fail("JPEG stream is malformed");
    const marker = buf[pos + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(pos + 5), width: buf.readUInt16BE(pos + 7) };
    }
    const len = buf.readUInt16BE(pos + 2);
    pos += 2 + len;
  }
  fail("no start-of-frame block found in JPEG");
}

// Gate: size, format, and dimensions, in that order.
function check(buf: Buffer): void {
  if (buf.length > MAX_BYTES) {
    fail(`file is ${buf.length} bytes, over the 1 MiB limit`);
  }
  let size: { width: number; height: number };
  if (buf.subarray(0, 8).equals(PNG_MAGIC)) {
    size = pngSize(buf);
  } else if (buf.subarray(0, 3).equals(JPG_MAGIC)) {
    size = jpgSize(buf);
  } else {
    fail("file is neither a PNG nor a JPEG (magic bytes do not match)");
  }
  if (size.width > MAX_SIDE || size.height > MAX_SIDE) {
    fail(`image is ${size.width}x${size.height}, over the 1024x1024 limit`);
  }
}

function main(): void {
  const here = new URL(".", import.meta.url).pathname;
  const source = join(here, "entry.png");
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const buf = readFileSync(source);
  check(buf);
  const target = join(outDir, "entry.png");
  copyFileSync(source, target);
  if (statSync(target).size !== buf.length) fail("copy came out short");
}

main();
