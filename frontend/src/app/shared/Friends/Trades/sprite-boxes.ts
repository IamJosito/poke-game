import boxes from './sprite-boxes.json';

/**
 * Where each species is inside its sprite of 96 × 96, in the order of the Pokédex: left, top, width
 * and height. The rest is empty, so with this they are all drawn as big. `scripts/sprite-boxes.mjs`
 * writes the list.
 */
export const SPRITE_BOXES = boxes as unknown as readonly (readonly [
  left: number,
  top: number,
  width: number,
  height: number,
])[];
