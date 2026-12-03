// Round 4 entry runner for news-image-20261203.
//
// The poster itself is a fixed file, entry.png, produced offline by the
// round-4 renderer. This program only validates that file against the
// competition picture gate and places a copy in the output directory.
//
// No network, no clock, no randomness: the same input always produces the
// same output file. Only Node built-ins are used.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1_048_576; // 1 MiB
const MAX_SIDE = 1024;

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);

function fail(message) {
  throw new Error(`entry gate failed: ${message}`);
}

// Read width/height out of a PNG's IHDR chunk (big-endian uint32s).
function pngSize(buf) {
  if (buf.length < 33) fail("PNG file is too short for an IHDR chunk");
  if (buf.toString("ascii", 12, 16) !== "IHDR") fail("PNG has no IHDR chunk");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

// Scan JPEG markers for a start-of-frame segment (baseline or progressive)
// and read its height/width (big-endian uint16s).
function jpegSize(buf) {
  let pos = 2;
  while (pos + 9 < buf.length) {
    if (buf[pos] !== 0xff) fail("JPEG marker stream is malformed");
    const marker = buf[pos + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      pos += 2;
      continue;
    }
    const segLen = buf.readUInt16BE(pos + 2);
    if (segLen < 2) fail("JPEG segment length is invalid");
    if (marker === 0xc0 || marker === 0xc2) {
      return { height: buf.readUInt16BE(pos + 5), width: buf.readUInt16BE(pos + 7) };
    }
    pos += 2 + segLen;
  }
  fail("JPEG has no start-of-frame segment");
}

function pictureSize(buf) {
  if (buf.subarray(0, 8).equals(PNG_MAGIC)) return pngSize(buf);
  if (buf.subarray(0, 3).equals(JPEG_MAGIC)) return jpegSize(buf);
  fail("file is neither a PNG nor a JPEG (magic bytes do not match)");
}

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "entry.png");
const bytes = readFileSync(source);

if (bytes.length > MAX_BYTES) {
  fail(`file is ${bytes.length} bytes, over the ${MAX_BYTES} byte limit`);
}
const { width, height } = pictureSize(bytes);
if (width > MAX_SIDE || height > MAX_SIDE) {
  fail(`picture is ${width}x${height}, over the ${MAX_SIDE}x${MAX_SIDE} limit`);
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, "entry.png");
writeFileSync(outPath, bytes);

// Read the file back and check it byte-for-byte against the source.
// If the write was cut short or corrupted, stop here with a clear
// error instead of quietly handing on a damaged picture.
const writtenBack = readFileSync(outPath);
if (!writtenBack.equals(bytes)) {
  fail(
    `output verification failed: the file written to ${outPath} ` +
      `(${writtenBack.length} bytes) does not match the source ` +
      `(${bytes.length} bytes)`,
  );
}
console.log(`wrote entry.png (${width}x${height}, ${bytes.length} bytes) to ${outDir}`);
