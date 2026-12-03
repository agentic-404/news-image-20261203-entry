// news-image-20261203 r5 — "THE DAY'S WIRE" (Node 22, stdlib only).
// The poster is entry.png beside this file. This program copies it to the
// output directory (MAKEFUN_OUTPUT_DIR, or /output) as entry.png, then
// reports any gate limit it is past (size, pixel size, or not a PNG/JPEG).
// Run locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { closeSync, copyFileSync, fstatSync, mkdirSync, openSync, readFileSync, readSync } from 'node:fs';
import { join } from 'node:path';

const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const SRC = new URL('./entry.png', import.meta.url);
const DEST = join(OUT_DIR, 'entry.png');

mkdirSync(OUT_DIR, { recursive: true });
copyFileSync(SRC, DEST);

// Write-then-verify: re-read the copy and compare it byte-for-byte with the
// source, so a truncated or corrupted copy fails loudly instead of silently.
const srcBytes = readFileSync(SRC);
const dstBytes = readFileSync(DEST);
if (!srcBytes.equals(dstBytes)) {
  console.error(`main.ts: verify failed — ${DEST} differs from entry.png (${srcBytes.length} vs ${dstBytes.length} bytes)`);
  process.exit(1);
}

// Gate limits (from the kit's gate): at most 1 MiB, at most 1024x1024 px,
// PNG or JPEG by magic bytes. The gate itself refuses a picture past them;
// this only prints the problems so a local run shows them before submitting.
for (const line of gateProblems(SRC, { maxBytes: 1048576, maxWidth: 1024, maxHeight: 1024 })) {
  console.error(line);
}

// ---- gate check helpers ----

/** One line per gate limit the picture at `file` is past; none when within them. */
function gateProblems(file: URL, limits: { maxBytes: number; maxWidth: number; maxHeight: number }): string[] {
  const fd = openSync(file, 'r');
  let byteCount: number;
  let head: Buffer;
  try {
    byteCount = fstatSync(fd).size;
    head = Buffer.alloc(Math.min(byteCount, 4 * 1024 * 1024));
    head = head.subarray(0, readSync(fd, head, 0, head.length, 0));
  } finally {
    closeSync(fd);
  }
  const name = file.pathname.slice(file.pathname.lastIndexOf('/') + 1);
  const size = pictureSize(head);
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  if (byteCount > limits.maxBytes) found.push(`picture cap: ${name} is ${n(byteCount)} bytes (max ${n(limits.maxBytes)})`);
  if (size === null) found.push(`picture: ${name} is neither a PNG nor a JPEG whose size can be read`);
  else if (size.width > limits.maxWidth || size.height > limits.maxHeight) found.push(`picture cap: ${name} is ${size.width}x${size.height} pixels (max ${limits.maxWidth}x${limits.maxHeight})`);
  else if (size.width < 1 || size.height < 1) found.push(`picture cap: ${name} is ${size.width}x${size.height} pixels (min 1x1)`);
  if (found.length === 0) return [];
  const facts = size === null ? `${n(byteCount)} bytes` : `${n(byteCount)} bytes, ${size.width}x${size.height} pixels`;
  return [`main.ts: copied ${name} (${facts}), but the gate refuses it:`, ...found.map((l) => `  ${l}`)];
}

/** A PNG's or JPEG's width/height in pixels from its first bytes, or null when neither. */
function pictureSize(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (at: number): number => (b[at]! << 8) | b[at + 1]!;
  const u32 = (at: number): number => ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 24 && pngMagic.every((v, i) => b[i] === v) && String.fromCharCode(...b.subarray(12, 16)) === 'IHDR') {
    return { width: u32(16), height: u32(20) };
  }
  if (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  // JPEG: walk segments to the first frame header (SOF0-SOF15 except DHT, JPG, DAC).
  let at = 2;
  while (at + 9 <= b.length && b[at] === 0xff) {
    const m = b[at + 1]!;
    if (m === 0xff) at += 1;
    else if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) at += 2;
    else if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: u16(at + 7), height: u16(at + 5) };
    else if (m === 0xd9 || m === 0xda) return null;
    else at += 2 + u16(at + 2);
  }
  return null;
}
