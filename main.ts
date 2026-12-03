// news-image-20261203 r2 — entry program.
//
// Copies the poster (entry.png, shipped in this repo) into the output
// directory and checks the competition's picture gate first: the file must
// be a whole PNG or JPEG, at most 1 MiB, at most 1024 px on a side.
// Node built-ins only. No network, no clock, no randomness — the same
// input bytes always produce the same output bytes.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1048576; // 1 MiB
const MAX_SIDE = 1024; // px

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPG_SIG = Buffer.from([0xff, 0xd8, 0xff]);

function pngSize(buf) {
  // After the 8-byte signature, the IHDR chunk holds width then height
  // as big-endian uint32 at offsets 16 and 20.
  if (buf.length < 24) return null;
  if (!buf.subarray(0, 8).equals(PNG_SIG)) return null;
  if (buf.toString("ascii", 12, 16) !== "IHDR") return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

function jpegSize(buf) {
  // Walk the marker segments until a start-of-frame (baseline or
  // progressive) gives height then width as big-endian uint16.
  if (buf.length < 4 || !buf.subarray(0, 3).equals(JPG_SIG)) return null;
  let p = 2;
  while (p + 9 < buf.length) {
    if (buf[p] !== 0xff) return null;
    const marker = buf[p + 1];
    if (marker === 0xd8 || marker === 0x01) { p += 2; continue; }
    if (marker >= 0xd0 && marker <= 0xd9) { p += 2; continue; }
    const len = buf.readUInt16BE(p + 2);
    if (len < 2 || p + 2 + len > buf.length) return null;
    if (marker === 0xc0 || marker === 0xc2) {
      return { h: buf.readUInt16BE(p + 5), w: buf.readUInt16BE(p + 7) };
    }
    p += 2 + len;
  }
  return null;
}

// Gate notes (the kit's picture gate, restated here in my own words):
// an entry is refused when the file is not a whole PNG/JPEG, when it is
// over 1 MiB, or when either side is over 1024 px. A refusal is a hard
// error — the program exits non-zero and writes nothing.
function gateCheck(buf) {
  if (buf.length > MAX_BYTES) {
    throw new Error(`picture over 1 MiB: ${buf.length} bytes`);
  }
  const size = pngSize(buf) ?? jpegSize(buf);
  if (!size) {
    throw new Error("picture is not a whole PNG or JPEG (bad magic bytes)");
  }
  if (size.w > MAX_SIDE || size.h > MAX_SIDE) {
    throw new Error(`picture over 1024x1024: ${size.w}x${size.h}`);
  }
  if (size.w < 1 || size.h < 1) {
    throw new Error(`picture has a zero side: ${size.w}x${size.h}`);
  }
  return size;
}

function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const src = join(here, "entry.png");
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const buf = readFileSync(src);
  const size = gateCheck(buf);
  mkdirSync(outDir, { recursive: true });
  const dest = join(outDir, "entry.png");
  writeFileSync(dest, buf);
  console.log(`wrote ${dest}: ${buf.length} bytes, ${size.w}x${size.h}`);
}

main();
