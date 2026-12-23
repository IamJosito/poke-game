import { DOT, Marks } from './frame';
import { drawMarks } from './marks';
import { COLOURS } from './palettes';

/** From how opaque a dot is drawn, by its place: see-through things are drawn as a pattern of dots */
const PATTERN = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) * 16);

const channels = (colour: string): number[] =>
  [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
const PALETTE = COLOURS.map(channels);
/** A colour as a canvas keeps it: its bytes are red, green, blue and alpha */
const packed = ([r, g, b]: number[]): number => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
const bucket = (r: number, g: number, b: number): number =>
  ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

/** The nearest colour of the palette for each group of colours, found the first time it is needed */
const nearest = new Uint32Array(1 << 15);
for (const colour of [...PALETTE].reverse()) {
  nearest[bucket(colour[0], colour[1], colour[2])] = packed(colour);
}

function nearestTo(key: number): number {
  const [r, g, b] = [(key >> 10) & 31, (key >> 5) & 31, key & 31].map((part) => part * 8 + 4);
  let best = Infinity;
  let found = PALETTE[0];
  for (const colour of PALETTE) {
    const distance = (colour[0] - r) ** 2 * 0.6 + (colour[1] - g) ** 2 + (colour[2] - b) ** 2 * 0.5;
    if (distance < best) {
      best = distance;
      found = colour;
    }
  }
  return (nearest[key] = packed(found));
}

/**
 * Draws the marks as pixel art: every dot takes the nearest colour of the palette, and is either
 * there or not. `scale`, `x0` and `y0` enlarge and move them, in units, without changing the size of the dots
 */
export function paintPixels(
  g: CanvasRenderingContext2D,
  marks: Marks,
  scale = 1,
  x0 = 0,
  y0 = 0,
): void {
  const { width, height } = g.canvas;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, width, height);
  g.setTransform(scale / DOT, 0, 0, scale / DOT, x0 / DOT, y0 / DOT);
  drawMarks(g, marks);
  const image = g.getImageData(0, 0, width, height);
  const dots = new Uint32Array(image.data.buffer);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      const dot = dots[i];
      const alpha = dot >>> 24;
      if (!alpha) {
        continue;
      }
      if (alpha < 250 && alpha < PATTERN[(y & 3) * 4 + (x & 3)]) {
        dots[i] = 0;
        continue;
      }
      const key = bucket(dot & 255, (dot >> 8) & 255, (dot >> 16) & 255);
      dots[i] = nearest[key] || nearestTo(key);
    }
  }
  g.putImageData(image, 0, 0);
}
