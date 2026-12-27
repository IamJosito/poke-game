import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deflateSync } from 'node:zlib';
import { boxOf } from './sprite-boxes.mjs';

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  return Buffer.concat([length, Buffer.from(type, 'latin1'), data, Buffer.alloc(4)]);
}

/** A PNG image of 4 × 3 with those rows, each one with its filter first */
function png(depth, colour, rows, transparent) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(4, 0);
  header.writeUInt32BE(3, 4);
  header.set([depth, colour], 8);
  return Buffer.concat([
    Buffer.alloc(8),
    chunk('IHDR', header),
    ...(transparent ? [chunk('tRNS', Buffer.from(transparent))] : []),
    chunk('IDAT', deflateSync(Buffer.from(rows.flat()))),
  ]);
}

describe('boxOf', () => {
  it('finds what is drawn in an image with a palette of 4 bits', () => {
    const rows = [
      [0, 0x00, 0x00],
      [0, 0x01, 0x20],
      [0, 0x00, 0x10],
    ];
    assert.deepEqual(boxOf(png(4, 3, rows, [0])), [1, 1, 2, 2]);
  });

  it('finds it by the alpha of each pixel, undoing the filters', () => {
    const clear = [0, 0, 0, 0];
    const drawn = [9, 9, 9, 255];
    const rows = [
      [0, ...clear, ...clear, ...clear, ...clear],
      // Each pixel is the difference with the one on its left
      [1, ...clear, ...clear, ...drawn, ...clear],
      // And here with the one above
      [2, ...clear, ...clear, ...clear, ...clear],
    ];
    assert.deepEqual(boxOf(png(8, 6, rows)), [2, 1, 2, 2]);
  });

  it('takes one colour as the transparent one', () => {
    const rows = [
      [0, 7, 7, 7, 7],
      [0, 7, 7, 7, 3],
      [0, 7, 7, 7, 7],
    ];
    assert.deepEqual(boxOf(png(8, 0, rows, [0, 7])), [3, 1, 1, 1]);
  });

  it('refuses an empty image', () => {
    const rows = Array.from({ length: 3 }, () => [0, 0, 0]);
    assert.throws(() => boxOf(png(4, 3, rows, [0])), /empty/);
  });
});
