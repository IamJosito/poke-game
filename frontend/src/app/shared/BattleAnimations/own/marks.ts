import { DOT, Marks } from './frame';
import { glyph, Pen } from './figures';
import { cl, mix, TAU } from './maths';
import { BAND, BOLT, FUELS, Glint, GLINTS, Material, P5, POINTED } from './palettes';

type Point = [x: number, y: number];

const oval = (g: Pen, c: string, x: number, y: number, rx: number, ry: number, r = 0): void => {
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(x, y, rx, ry, r, 0, TAU);
  g.fill();
};
const shape = (g: Pen, c: string, ...p: number[]): void => {
  g.fillStyle = c;
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.fill();
};
/** The colours of a big spark and a small one */
const glint = (c: Glint): string[] =>
  c in GLINTS ? GLINTS[c as keyof typeof GLINTS] : [P5[c as Material][4], P5[c as Material][2]];

function star(g: Pen, x: number, y: number, r: number, n: number, inner: number, rot = 0): void {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const q = i % 2 ? r * inner : r * (i % 4 ? 0.72 : 1),
      a = (i * Math.PI) / n + rot;
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.closePath();
  g.fill();
}
/** A claw mark, from the top right to the bottom left */
function crescent(
  g: Pen,
  x: number,
  y: number,
  L: number,
  w: number,
  from: number,
  to: number,
): void {
  const P = (u: number): Point => [
      x + mix(L * 0.55, -L * 0.55, u) + Math.sin(u * Math.PI) * 12,
      y + mix(-L, L, u),
    ],
    n = 14;
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const [a, b] = P(mix(from, to, i / n));
    g.lineTo(a, b);
  }
  for (let i = n; i >= 0; i--) {
    const [a, b] = P(mix(from, to, i / n)),
      q = Math.sin((i / n) * Math.PI) * w;
    g.lineTo(a + q, b + q * 0.5);
  }
  g.closePath();
  g.fill();
}
const line = (g: Pen, P: Point[], w: number, c: string): void => {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.beginPath();
  P.forEach((p) => g.lineTo(...p));
  g.stroke();
};

/** Draws everything of one side of the Pokémon, in the order of the design */
export function drawMarks(g: Pen, marks: Marks): void {
  g.lineJoin = 'miter';
  g.miterLimit = 4;
  g.globalAlpha = 1;
  for (const [x, y, rx, a] of marks.scorch) {
    g.globalAlpha = a;
    oval(g, '#3a2238', x, y, rx, rx * 0.26);
    oval(g, '#a81f3a', x, y, rx * 0.72, rx * 0.17);
    oval(g, '#ff8f1f', x, y, rx * 0.42, rx * 0.09);
  }
  g.globalAlpha = 1;
  for (const [x0, y0, x1, y1, a, c] of marks.streak) {
    g.globalAlpha = a;
    line(
      g,
      [
        [x0, y0],
        [x1, y1],
      ],
      2,
      c || '#ffffff',
    );
  }
  g.globalAlpha = 1;
  for (const [c, q] of BAND) for (const [P, w] of marks.band) if (w * q > 0.8) line(g, P, w * q, c);
  for (const [x, y, r, a, p] of marks.puff) {
    const c = P5[p];
    g.globalAlpha = cl(a) * 0.8;
    for (const [q, dy, k] of [
      [c[1], 0, 1],
      [c[2], -0.16, 0.8],
    ] as const) {
      oval(g, q, x, y + r * dy, r * 0.8 * k, r * 0.72 * k);
      oval(g, q, x - r * 0.62, y + r * (0.2 + dy), r * 0.56 * k, r * 0.46 * k);
      oval(g, q, x + r * 0.62, y + r * (0.16 + dy), r * 0.6 * k, r * 0.5 * k);
    }
    oval(g, c[3], x - r * 0.16, y - r * 0.36, r * 0.4, r * 0.22);
  }
  g.globalAlpha = 1;
  for (const [x, y, r, a, dark] of marks.smoke) {
    g.globalAlpha = a * 0.85;
    oval(g, dark ? '#2c2a3e' : '#565a70', x, y, r, r);
    oval(g, dark ? '#565a70' : '#7a7f96', x - r * 0.2, y - r * 0.25, r * 0.6, r * 0.6);
  }
  g.globalAlpha = 1;
  for (let n = 0; n < 5; n++)
    for (const [x, y, r, a, p] of marks.fire) {
      const [c, q] = FUELS[p][n],
        R = r * q * (n > 1 && p !== 'w' ? 1 - a * 0.55 : 1);
      if (R < 0.8) continue;
      oval(g, c, x, y, R, R);
      if (a > 0.35 && POINTED.has(p))
        shape(g, c, x - R * 0.9, y, x - R * 0.1, y - R * 1.6, x + R * 0.8, y);
    }
  for (const [x, y, r, q] of marks.rock) {
    g.fillStyle = '#3a2238';
    g.beginPath();
    for (let i = 0; i < 7; i++)
      g.lineTo(
        x + Math.cos(q + (i * TAU) / 7) * r * (i % 2 ? 1 : 0.8),
        y + Math.sin(q + (i * TAU) / 7) * r * (i % 2 ? 1 : 0.8),
      );
    g.fill();
    oval(g, '#ee4a24', x, y, r * 0.5, r * 0.4, q);
    oval(g, '#ffd447', x, y, r * 0.25, r * 0.2, q);
  }
  for (const [x, y, r, sq, a, c] of marks.ring) {
    g.globalAlpha = cl(a * 1.6);
    g.strokeStyle = c in GLINTS ? GLINTS[c as keyof typeof GLINTS][0] : P5[c as Material][3];
    g.lineWidth = 5 * a + 0.6;
    g.beginPath();
    g.ellipse(x, y, Math.max(r, 0.1), Math.max(r * sq, 0.1), 0, 0, TAU);
    g.stroke();
  }
  g.globalAlpha = 1;
  for (const [x, y, r] of marks.orb) oval(g, '#7a22b8', x, y, r, r);
  for (const [x, y, r] of marks.orb)
    oval(g, '#d865ff', x - r * 0.1, y - r * 0.1, r * 0.72, r * 0.72);
  for (const [x, y, r] of marks.orb)
    oval(g, '#ffe6ff', x - r * 0.2, y - r * 0.22, r * 0.36, r * 0.36);
  for (const d of marks.dome) dome(g, ...d);
  for (const [x, y, r, a, p] of marks.star) {
    g.globalAlpha = cl(a * 2);
    g.fillStyle = p ? P5[p][2] : '#ffc21a';
    star(g, x, y, r, 8, 0.42, 0.2);
    g.fillStyle = '#fff';
    star(g, x, y, r * 0.66, 8, 0.42, 0.2);
  }
  g.globalAlpha = 1;
  for (const f of marks.fist) fist(g, ...f);
  for (const f of marks.fang) fang(g, ...f);
  for (const [x, y, L, to, from] of marks.slash) {
    g.fillStyle = '#c92a4a';
    crescent(g, x, y, L * 1.08, 14, from, to);
    g.fillStyle = '#ffc46b';
    crescent(g, x + 1.5, y, L, 9.5, from, to);
    g.fillStyle = '#fff';
    crescent(g, x + 2.5, y, L * 0.95, 5.3, from, to);
  }
  drawLines(g, marks);
  for (const mark of marks.gl) glyph(g, ...mark);
  for (const [c, q] of BOLT)
    for (const [P, w] of marks.bolt) if (w > 0.25) line(g, P, Math.max(w * q, 1), c);
  for (const [x, y, r, c] of marks.spark) {
    if (r < 0.35) continue;
    const q = r > 1.7 ? 2 : 1,
      sn = (v: number) => Math.round(v / DOT) * DOT;
    g.fillStyle = glint(c)[r > 1.2 ? 0 : 1];
    g.fillRect(sn(x), sn(y), DOT * q, DOT * q);
  }
  for (const [x, y, r, a, q] of marks.sun) {
    g.globalAlpha = a;
    for (let i = 0; i < 12; i++) {
      const w = q + (i * TAU) / 12,
        L = r * (i % 2 ? 1.95 : 1.55),
        v = 0.13;
      shape(
        g,
        i % 2 ? '#ffc21a' : '#ff8f1f',
        x + Math.cos(w - v) * r * 1.14,
        y + Math.sin(w - v) * r * 1.14,
        x + Math.cos(w) * L,
        y + Math.sin(w) * L,
        x + Math.cos(w + v) * r * 1.14,
        y + Math.sin(w + v) * r * 1.14,
      );
    }
    oval(g, '#ff8f1f', x, y, r * 1.06, r * 1.06);
    oval(g, '#ffd447', x, y, r * 0.94, r * 0.94);
    oval(g, '#fff27a', x - r * 0.08, y - r * 0.08, r * 0.74, r * 0.74);
    oval(g, '#fffce0', x - r * 0.18, y - r * 0.2, r * 0.44, r * 0.44);
  }
  g.globalAlpha = 1;
}

function fist(g: Pen, x: number, y: number, z: number, dir: number, a: number): void {
  g.save();
  g.globalAlpha = a;
  g.translate(x, y);
  g.scale((dir * z) / 20, z / 20);
  const O = '#3a2238',
    R = (c: string, X: number, Y: number, w: number, h: number, r: number) => {
      g.fillStyle = c;
      g.beginPath();
      g.roundRect(X, Y, w, h, r);
      g.fill();
    };
  R(O, -24, -13, 20, 27, 5);
  R(O, -13, -18, 33, 37, 8);
  R('#ff8f1f', -22, -11, 16, 23, 3);
  R('#ffd447', -11, -16, 24, 33, 6);
  for (let i = 0; i < 4; i++) {
    R(O, 5, -17 + i * 8.4, 15, 9.6, 4);
    R(i < 2 ? '#fffce0' : '#ffd447', 6.4, -15.6 + i * 8.4, 12, 6.8, 3);
  }
  R(O, -7, -2, 16, 10, 5);
  R('#ff8f1f', -5.6, -0.6, 13, 7, 3.5);
  g.restore();
}
/** Two rows of fangs that close */
function fang(g: Pen, x: number, y: number, z: number, open: number, a: number): void {
  g.save();
  g.globalAlpha = a;
  g.translate(x, y);
  g.scale(z / 40, z / 40);
  for (const v of [-1, 1]) {
    const Y = v * (8 + open * 44);
    for (let i = 0; i < 5; i++) {
      const X = -36 + i * 18,
        L = i % 4 ? (i === 2 ? 20 : 26) : 32;
      shape(g, '#a81f3a', X - 11, Y + v * 8, X + 11, Y + v * 8, X, Y - v * (L + 5));
      shape(g, '#ff8f1f', X - 8.5, Y + v * 6, X + 8.5, Y + v * 6, X, Y - v * L);
      shape(g, '#fffce0', X - 5, Y + v * 3, X + 5, Y + v * 3, X, Y - v * (L - 7));
    }
    shape(g, '#a81f3a', -50, Y + v * 4, 50, Y + v * 4, 38, Y + v * 15, -38, Y + v * 15);
    shape(g, '#ee4a24', -44, Y + v * 5, 44, Y + v * 5, 34, Y + v * 12, -34, Y + v * 12);
  }
  g.restore();
}
function dome(
  g: Pen,
  x: number,
  y: number,
  r: number,
  a: number,
  hit: number,
  up: number,
  dir = 1,
): void {
  g.save();
  g.beginPath();
  g.ellipse(x, y, r, r * 0.94, 0, 0, TAU);
  g.clip();
  g.globalAlpha = a * 0.28;
  g.fillStyle = '#2fd3b0';
  g.fillRect(x - r, y - r, r * 2, r * 2);
  const S = 15,
    hw = S * Math.sqrt(3);
  for (let j = -5; j <= 5; j++)
    for (let i = -4; i <= 4; i++) {
      const cx = i * hw + (j & 1 ? hw / 2 : 0),
        cy = j * S * 1.5,
        d = Math.hypot(cx, cy) / r;
      if (d > 1.15) continue;
      const k = 1 - 0.16 * d * d,
        px = x + cx * k,
        py = y + cy * k * 0.94;
      const wave =
          hit >= 0
            ? cl(1 - Math.abs(Math.hypot(cx - 66 * dir, cy + 38 * dir) / 120 - hit * 1.3) * 5)
            : 0,
        z = Math.max(wave, up < 1 ? cl(1 - Math.abs((1 - cy / r) / 2 - up) * 4) : 0);
      g.beginPath();
      for (let n = 0; n < 6; n++) {
        const q = Math.PI / 6 + (n * Math.PI) / 3;
        g.lineTo(px + Math.cos(q) * S * k * 0.93, py + Math.sin(q) * S * k * 0.88);
      }
      g.closePath();
      if (z > 0.05) {
        g.globalAlpha = a * z * 0.85;
        g.fillStyle = '#e6fff6';
        g.fill();
      }
      g.globalAlpha = a * (0.25 + 0.65 * d);
      g.strokeStyle = d > 0.7 ? '#c8fff0' : '#5ff0cf';
      g.lineWidth = 1.7;
      g.stroke();
    }
  g.globalAlpha = a * 0.75;
  g.strokeStyle = '#fff';
  g.lineWidth = 4;
  g.beginPath();
  g.ellipse(x, y, r * 0.82, r * 0.77, 0, 3.6, 4.4);
  g.stroke();
  g.restore();
  g.globalAlpha = a;
  for (const [c, w] of [
    ['#1f9f8c', 6],
    ['#c8fff0', 2],
  ] as const) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.94, 0, 0, TAU);
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** How wide each colour of a line is */
const LINE = [1.9, 1.5, 1.05, 0.56, 0.22];

function drawLines(g: Pen, marks: Marks): void {
  for (let n = 0; n < 5; n++)
    for (const [P, w, p, a] of marks.ln) {
      if (w * LINE[n] < 0.7) continue;
      g.globalAlpha = cl(a);
      g.strokeStyle = P5[p][n];
      g.lineWidth = w * LINE[n];
      g.lineCap = 'round';
      g.beginPath();
      P.forEach((q) => g.lineTo(q[0], q[1]));
      g.stroke();
    }
  g.lineCap = 'butt';
  g.globalAlpha = 1;
}
