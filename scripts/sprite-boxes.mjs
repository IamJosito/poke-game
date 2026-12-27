// Finds out where each species is inside its sprite of 96 × 96, looking for the pixels that are not
// transparent, and writes it to frontend/src/app/shared/Friends/Trades/sprite-boxes.json: left, top,
// width and height, one species per line in the order of the Pokédex. How many species there are is only
// written in species-limit.json: run `node scripts/sprite-boxes.mjs` after changing it.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

const SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';
const PARALLEL = 8;
const ATTEMPTS = 4;
const HEADER = 8;
/** Values of each pixel by the colour type of the PNG: grey, RGB, palette, grey and RGB with alpha */
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/** The parts of a PNG file, those of the same type joined */
function chunksOf(file) {
  const chunks = {};
  for (let at = HEADER; at < file.length; ) {
    const length = file.readUInt32BE(at);
    const type = file.toString('latin1', at + 4, at + 8);
    const data = file.subarray(at + 8, at + 8 + length);
    chunks[type] = chunks[type] ? Buffer.concat([chunks[type], data]) : data;
    at += length + 12;
  }
  return chunks;
}

function paeth(left, up, corner) {
  const estimate = left + up - corner;
  const [a, b, c] = [left, up, corner].map((value) => Math.abs(estimate - value));
  return a <= b && a <= c ? left : b <= c ? up : corner;
}

/** The bytes of each row of the image, once the filter each one was saved with is undone */
function rowsOf(data, height, stride, pixel) {
  const rows = [];
  let before = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const start = y * (stride + 1);
    const filter = data[start];
    const row = Buffer.from(data.subarray(start + 1, start + 1 + stride));
    for (let x = 0; x < stride; x++) {
      const left = x >= pixel ? row[x - pixel] : 0;
      const corner = x >= pixel ? before[x - pixel] : 0;
      const up = before[x];
      row[x] += [0, left, up, (left + up) >> 1, paeth(left, up, corner)][filter];
    }
    rows.push(row);
    before = row;
  }
  return rows;
}

/** Left, top, width and height of what is not transparent in a PNG image */
export function boxOf(file) {
  const { IHDR, IDAT, tRNS } = chunksOf(file);
  const [width, height] = [IHDR.readUInt32BE(0), IHDR.readUInt32BE(4)];
  const [depth, colour, , , interlaced] = IHDR.subarray(8);
  if (interlaced) {
    throw new Error('Interlaced images are not read');
  }
  const channels = CHANNELS[colour];
  const stride = Math.ceil((width * channels * depth) / 8);
  const rows = rowsOf(inflateSync(IDAT), height, stride, Math.max(1, (channels * depth) / 8));
  const value = (row, index) => {
    if (depth >= 8) {
      return row[(index * depth) / 8];
    }
    const shift = 8 - depth - ((index * depth) % 8);
    return (row[Math.floor((index * depth) / 8)] >> shift) & ((1 << depth) - 1);
  };
  const alpha = (row, x) => {
    if (colour === 3) {
      return tRNS?.[value(row, x)] ?? 255;
    }
    if (colour === 4 || colour === 6) {
      return value(row, x * channels + channels - 1);
    }
    // Only one grey, or one colour, is the transparent one
    const clear = Array.from({ length: channels }, (_, channel) => tRNS?.readUInt16BE(channel * 2));
    return clear.every((key, channel) => key === value(row, x * channels + channel)) ? 0 : 255;
  };
  let [left, top, right, bottom] = [width, height, -1, -1];
  rows.forEach((row, y) => {
    for (let x = 0; x < width; x++) {
      if (alpha(row, x)) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  });
  if (right < 0) {
    throw new Error('The image is empty');
  }
  return [left, top, right - left + 1, bottom - top + 1];
}

async function download(url, attempt = 1) {
  const response = await fetch(url).catch((error) => ({ ok: false, status: error.message }));
  if (response.ok) {
    return Buffer.from(await response.arrayBuffer());
  }
  if (attempt >= ATTEMPTS) {
    throw new Error(`${response.status} ${url}`);
  }
  await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
  return download(url, attempt + 1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { species } = JSON.parse(
    await readFile(new URL('./species-limit.json', import.meta.url), 'utf8'),
  );
  const output = fileURLToPath(
    new URL('../frontend/src/app/shared/Friends/Trades/sprite-boxes.json', import.meta.url),
  );
  const boxes = [];
  for (let first = 1; first <= species; first += PARALLEL) {
    const ids = Array.from(
      { length: Math.min(PARALLEL, species - first + 1) },
      (_, index) => first + index,
    );
    boxes.push(
      ...(await Promise.all(ids.map(async (id) => boxOf(await download(`${SPRITES}/${id}.png`))))),
    );
  }
  await writeFile(output, `[\n${boxes.map((box) => `  [${box.join(', ')}]`).join(',\n')}\n]\n`);
  console.log(`Written ${output}: ${boxes.length} species`);
}
