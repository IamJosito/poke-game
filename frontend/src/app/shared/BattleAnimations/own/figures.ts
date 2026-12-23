import { cl, TAU } from './maths';
import { Material, P5 } from './palettes';

export type Pen = CanvasRenderingContext2D;

/** The figures of the design: outlines in a box from -10 to 10 */
const SHAPES = {
  hoja: 'M0-10C8-5 7 5 0 10C-7 5-8-5 0-10Z',
  petalo: 'M0-6C3-11 9-6 6 1C4 6 2 8 0 10C-2 8-4 6-6 1C-9-6-3-11 0-6Z',
  corazon: 'M0 9C-12 0-10-9-4-9C-1-9 0-7 0-5C0-7 1-9 4-9C10-9 12 0 0 9Z',
  cristal: 'M0-10L4-3L3 7L0 10L-3 7L-4-3Z',
  piedra: 'M-8-3L-3-9L5-8L9-1L7 6L0 9L-7 6Z',
  gota: 'M0-10C4-3 7 0 7 4A7 6 0 0 1-7 4C-7 0-4-3 0-10Z',
  estrella: 'M0-10L2.6-3.4L9.5-3.1L4 1.3L5.9 8.1L0 4.2L-5.9 8.1L-4 1.3L-9.5-3.1L-2.6-3.4Z',
  brillo: 'M0-10L2-2L10 0L2 2L0 10L-2 2L-10 0L-2-2Z',
  nota: 'M0 5A4 3.4 0 1 1-2 3L-2-9L8-6L8-2L0-4.500Z',
  pluma: 'M0-10C6-7 6 2 1 7L0 10L-1 7C-6 2-6-7 0-10Z',
  hueso: 'M-6-2L6-2C6-6 11-5 9-1C12 1 9 6 6 2L-6 2C-6 6-11 5-9 1C-12-1-9-6-6-2Z',
  pua: 'M0-10L3-2L10 6L2 4L0 9L-2 4L-10 6L-3-2Z',
  aguja: 'M0-10L2.4 7L0 10L-2.4 7Z',
  zarpa: 'M-8-9C5-8 10 1 7 10C3 1-2-5-8-9Z',
  luna: 'M3-9A9 9 0 1 0 8 5A8 8 0 0 1 3-9Z',
  nube: 'M-7 5A4 4 0 0 1-7-2A5 5 0 0 1 2-5A4 4 0 0 1 8-1A3 3 0 0 1 8 5Z',
  semilla: 'M0-8C6-5 6 5 0 8C-6 5-6-5 0-8Z',
  bola: 'M0-9A9 9 0 1 0 .1-9Z',
  espada: 'M0-10L2-7L2 3L6 3L6 5.500L2 5.500L2 10L-2 10L-2 5.500L-6 5.500L-6 3L-2 3L-2-7Z',
  escudo: 'M0-10L8-7L8 0C8 5 4 8 0 10C-4 8-8 5-8 0L-8-7Z',
  pie: 'M-5-10L3-10L3 1L10 4Q11 8 8 9L-5 9Q-7 8-6 4Z',
  palma:
    'M-7 0L-7-5Q-5.500-7-4-5L-4-8Q-2.500-10-1-8L-1-9Q1-11 2-9L2-8Q4-10 5-7L5-1L8-3Q10-2 8 1L4 8Q0 10-4 8Q-7 5-7 0Z',
  cuerno: 'M-10-5L10 0L-10 5Q-7 0-10-5Z',
  taladro: 'M-10-7L-4-6L-2-4L4-3L5-1.500L10 0L5 1.500L4 3L-2 4L-4 6L-10 7Z',
  duda: 'M-5-5A5 5 0 1 1 1.500 1L1.500 4L-1.500 4L-1.500-1.500A2.500 2.500 0 1 0-2-5ZM-1.500 6L1.500 6L1.500 9L-1.500 9Z',
  aviso: 'M-2.500-10L2.500-10L1.300 3L-1.300 3ZM-1.700 6L1.700 6L1.700 9.500L-1.700 9.500Z',
  zeta: 'M-7-8L7-8L7-4.500L-1.500 4.500L7 4.500L7 8L-7 8L-7 4.500L1.500-4.500L-7-4.500Z',
  labios: 'M0-3C3-8 10-4 10 0C6 7-6 7-10 0C-10-4-3-8 0-3Z',
  ala: 'M-9 8C-9-6 0-10 10-9C8-5 8-4 4-3C6-1 4 1 0 1C2 3-1 5-4 4C-4 6-6 8-9 8Z',
  flecha: 'M0-10L8-1L3-1L3 9L-3 9L-3-1L-8-1Z',
  mas: 'M-3-9L3-9L3-3L9-3L9 3L3 3L3 9L-3 9L-3 3L-9 3L-9-3L-3-3Z',
  gema: 'M0-10L8-2L0 10L-8-2Z',
  huevo: 'M0-10C6-8 8 2 7 4C6 11-6 11-7 4C-8 2-6-8 0-10Z',
  rayo: 'M2-10L-6 1L-1 1L-3 10L6-2L1-2Z',
  candado:
    'M-7-1L-5-1L-5-4A5 5 0 0 1 5-4L5-1L7-1L7 9L-7 9ZM-2.500-1L2.500-1L2.500-4A2.500 2.500 0 0 0-2.500-4Z',
  eslabon: 'M-8-4L8-4Q11 0 8 4L-8 4Q-11 0-8-4ZM-6-1.500L-6 1.500L6 1.500L6-1.500Z',
  mascara: 'M-9-7Q0-11 9-7Q10 4 0 10Q-10 4-9-7ZM-7-3L-2-1L-5 2ZM7-3L2-1L5 2ZM-4 6Q0 2 4 6Q0 8-4 6Z',
  calavera:
    'M-8-2A8 8 0 0 1 8-2Q8 3 5 4L5 8L-5 8L-5 4Q-8 3-8-2ZM-5-2A2 2 0 1 0-1-2A2 2 0 1 0-5-2ZM1-2A2 2 0 1 0 5-2A2 2 0 1 0 1-2Z',
  carta: 'M-7-9L7-9L7 9L-7 9ZM-4-6L-4 6L4 6L4-6Z',
  hexa: 'M0-9L8-4.500L8 4.500L0 9L-8 4.500L-8-4.500Z',
  colmillo: 'M-5-9Q0-6 5-9L0 10Z',
  cadena: 'M0-9A9 9 0 1 0 .1-9ZM0-5A5 5 0 1 1-.1-5Z',
  diana:
    'M0-10A10 10 0 1 0 .1-10ZM0-7A7 7 0 1 1-.1-7ZM-1-4L1-4L1-1L4-1L4 1L1 1L1 4L-1 4L-1 1L-4 1L-4-1L-1-1Z',
  tambor: 'M-9-5A9 3 0 0 1 9-5L9 5A9 3 0 0 1-9 5Z',
  bayas: 'M-5 0A4 4 0 1 0-4.900 0ZM5 0A4 4 0 1 0 5.100 0ZM0-8A4 4 0 1 0 .1-8Z',
  reloj: 'M-7-10L7-10L1 0L7 10L-7 10L-1 0Z',
  cola: 'M-9 8C-4 8 0 4 1-2C2-7 6-10 10-8C6-6 6-2 5 2C3 9-4 11-9 8Z',
  cruz: 'M-8-5L-5-8L0-3L5-8L8-5L3 0L8 5L5 8L0 3L-5 8L-8 5L-3 0Z',
  mano: 'M-9-4L2-5L9-3Q11-1 8 0L1 0L1 2L6 3Q7 5 4 5L-9 5Z',
  cabeza: 'M-9-8Q9-12 10 0Q9 12-9 8Q-4 0-9-8Z',
  chispa: 'M0-10L1.500-1.500L10 0L1.500 1.500L0 10L-1.500 1.500L-10 0L-1.500-1.500Z',
  dado: 'M-8-8L8-8L8 8L-8 8ZM-5-5L-2-5L-2-2L-5-2ZM2 2L5 2L5 5L2 5ZM2-5L5-5L5-2L2-2ZM-5 2L-2 2L-2 5L-5 5Z',
};

/** Those with more colours than an outline can have */
const DRAWN = {
  burbuja(g: Pen, c: string[]) {
    g.globalAlpha *= 0.35;
    g.fillStyle = c[2];
    g.beginPath();
    g.arc(0, 0, 9, 0, TAU);
    g.fill();
    g.globalAlpha /= 0.35;
    g.strokeStyle = c[1];
    g.lineWidth = 2.6;
    g.stroke();
    g.strokeStyle = c[3];
    g.lineWidth = 1.2;
    g.stroke();
    g.fillStyle = c[4];
    g.beginPath();
    g.arc(-3.5, -4, 2.2, 0, TAU);
    g.fill();
  },
  flor(g: Pen, c: string[]) {
    for (const [q, r] of [
      [c[0], 5.4],
      [c[2], 4.2],
    ] as const)
      for (let i = 0; i < 5; i++) {
        g.fillStyle = q;
        g.beginPath();
        g.arc(
          Math.cos((i * TAU) / 5 - 1.57) * 5.6,
          Math.sin((i * TAU) / 5 - 1.57) * 5.6,
          r,
          0,
          TAU,
        );
        g.fill();
      }
    g.fillStyle = '#ffe57a';
    g.beginPath();
    g.arc(0, 0, 3, 0, TAU);
    g.fill();
  },
  copo(g: Pen, c: string[]) {
    for (const [q, w] of [
      [c[0], 4.6],
      [c[4], 2.2],
    ] as const) {
      g.strokeStyle = q;
      g.lineWidth = w;
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6,
          x = Math.cos(a),
          y = Math.sin(a);
        g.moveTo(0, 0);
        g.lineTo(x * 9.5, y * 9.5);
        for (const v of [-0.6, 0.6]) {
          g.moveTo(x * 5.5, y * 5.5);
          g.lineTo(x * 5.5 + Math.cos(a + v) * 3.4, y * 5.5 + Math.sin(a + v) * 3.4);
        }
      }
      g.stroke();
    }
  },
  ojo(g: Pen, c: string[]) {
    g.lineWidth = 2.6;
    g.strokeStyle = c[0];
    g.fillStyle = c[4];
    g.beginPath();
    g.moveTo(-10, 0);
    g.quadraticCurveTo(0, -11, 10, 0);
    g.quadraticCurveTo(0, 11, -10, 0);
    g.closePath();
    g.stroke();
    g.fill();
    g.fillStyle = c[1];
    g.beginPath();
    g.arc(0, 0, 4.4, 0, TAU);
    g.fill();
    g.fillStyle = c[0];
    g.beginPath();
    g.ellipse(0, 0, 1.7, 3.6, 0, 0, TAU);
    g.fill();
  },
  espiral(g: Pen, c: string[]) {
    for (const [q, w] of [
      [c[0], 4.4],
      [c[3], 2.2],
    ] as const) {
      g.strokeStyle = q;
      g.lineWidth = w;
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * TAU * 2.4;
        g.lineTo((Math.cos(a) * i) / 4.2, (Math.sin(a) * i) / 4.2);
      }
      g.stroke();
    }
  },
  puno(g: Pen, c: string[]) {
    const R = (q: string, X: number, Y: number, w: number, h: number, r: number) => {
      g.fillStyle = q;
      g.beginPath();
      g.roundRect(X, Y, w, h, r);
      g.fill();
    };
    R(c[0], -12, -6.5, 10, 13.5, 2.5);
    R(c[0], -6.5, -9, 16.5, 18.5, 4);
    R(c[2], -11, -5.5, 8, 11.5, 1.5);
    R(c[2], -5.5, -8, 12, 16.5, 3);
    for (let i = 0; i < 4; i++) {
      R(c[0], 2.5, -8.5 + i * 4.2, 7.5, 4.8, 2);
      R(i < 2 ? c[4] : c[3], 3.2, -7.8 + i * 4.2, 6, 3.4, 1.5);
    }
    R(c[0], -3.5, -1, 8, 5, 2.5);
    R(c[3], -2.8, -0.3, 6.5, 3.5, 1.7);
  },
};

export type Figure = keyof typeof SHAPES | keyof typeof DRAWN;

export const FIGURES = [...Object.keys(SHAPES), ...Object.keys(DRAWN)] as Figure[];

const paths = new Map<string, Path2D>();
const path = (name: keyof typeof SHAPES): Path2D => {
  let found = paths.get(name);
  if (!found) {
    paths.set(name, (found = new Path2D(SHAPES[name])));
  }
  return found;
};
/** Materials with no shine */
const MATTE = new Set<Material>(['roca', 'lodo', 'arena', 'oscuro']);

/** A figure of radius [r] turned by [q]; [fl] of -1 mirrors it */
export function glyph(
  g: Pen,
  k: Figure,
  x: number,
  y: number,
  r: number,
  q: number,
  p: Material,
  a = 1,
  fl = 1,
): void {
  if (r < 0.8 || a <= 0.02) return;
  const c = P5[p];
  g.save();
  g.globalAlpha = cl(a);
  g.translate(x, y);
  g.rotate(q);
  g.scale((r / 10) * fl, r / 10);
  g.lineJoin = 'round';
  if (k in DRAWN) DRAWN[k as keyof typeof DRAWN](g, c);
  else {
    const d = path(k as keyof typeof SHAPES);
    g.strokeStyle = c[0];
    g.lineWidth = Math.min(5, 26 / r);
    g.stroke(d);
    g.fillStyle = c[2];
    g.fill(d, 'evenodd');
    if (r > 6) {
      g.save();
      g.clip(d, 'evenodd');
      g.fillStyle = c[3];
      g.translate(-2.6, -2.8);
      g.scale(0.82, 0.82);
      g.fill(d, 'evenodd');
      g.restore();
      if (r > 11 && !MATTE.has(p)) {
        g.save();
        g.clip(d, 'evenodd');
        g.fillStyle = c[4];
        g.translate(-4.6, -5);
        g.scale(0.5, 0.5);
        g.fill(d, 'evenodd');
        g.restore();
      }
    }
  }
  g.restore();
}
