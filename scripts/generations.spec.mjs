import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { splitByGeneration } from './generations.mjs';

const GENERATIONS = JSON.parse(
  await readFile(
    new URL('../frontend/src/app/catalog/generations.json', import.meta.url),
    'utf8',
  ),
);
const upTo = (count) => Array.from({ length: count }, (_, index) => ({ id: index + 1 }));
const summary = (count, generations = GENERATIONS) =>
  splitByGeneration(upTo(count), generations).map(([number, own]) => [
    number,
    own[0].id,
    own.at(-1).id,
  ]);

describe('splitByGeneration', () => {
  it('shares out the species of the game, however many there are', () => {
    assert.deepEqual(summary(151), [[1, 1, 151]]);
    assert.deepEqual(summary(251), [
      [1, 1, 151],
      [2, 152, 251],
    ]);
    // Halfway through a generation, it has those there are
    assert.deepEqual(summary(300).at(-1), [3, 252, 300]);
    assert.equal(summary(649).length, 5);
  });

  it('only needs a line more for a new generation', () => {
    assert.throws(() => summary(650), /species 650/);
    const kalos = { number: 6, region: 'kalos', first: 650, last: 721 };
    assert.deepEqual(summary(721, [...GENERATIONS, kalos]).at(-1), [6, 650, 721]);
  });
});
