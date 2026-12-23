/** The arithmetic every own animation is written with. Names and formulas are those of the design */

export const TAU = Math.PI * 2;

export const cl = (value: number, low = 0, high = 1): number =>
  Math.min(high, Math.max(low, value));
export const mix = (from: number, to: number, part: number): number => from + (to - from) * part;
/** How much of the stretch from [start] to [end] has gone by at [t], from 0 to 1 */
export const span = (t: number, start: number, end: number): number =>
  cl((t - start) / (end - start));
export const out = (part: number): number => 1 - (1 - part) ** 3;
export const inn = (part: number): number => part * part;
export const soft = (part: number): number => part * part * (3 - 2 * part);

/** Chance with a seed, from 0 to 1: the same number always gives the same one */
export const rnd = (seed: number): number => {
  const wave = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return wave - Math.floor(wave);
};
