import type { Cue, Fighter, OwnMove } from '../frame';
import { cl, inn, mix, out, rnd, soft, span, TAU } from '../maths';
import type { Material } from '../palettes';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';

/** The eyes that are left of whoever is not there, where it was; [k] how open they are */
const eyes = (A: Fighter, k: number, p: Material): void => {
  for (const q of [-1, 1]) K.gl('ojo', A.x + q * 13, A.y - 30, 8 * k, q * 0.3, p);
};
/** The first turn of Shadow Force and Phantom Force: it goes into the shadows, or gets [small] */
const vanishing = (p: Material, other: Material, small: boolean, sounds: Cue[]): OwnMove =>
  ofPieces(1.2, 31, sounds, (t, s, A) => {
    K.dk(0.6 * (1 - span(t, 0.85, 1.2)) + 0.0001, 9);
    const u = soft(span(t, 0.3, 0.85));
    s.a.op = 1 - u;
    if (small) s.a.s *= 1 - 0.6 * u;
    for (let i = 0; i < 3; i++)
      K.ln(
        X.arc(
          A.x,
          A.y,
          70 * K.env(0.05, 0.95) * (1 - i * 0.22),
          t * 7 + i * 2,
          t * 7 + i * 2 + 4,
          0.9,
        ),
        4,
        i % 2 ? p : other,
      );
    if (!small) K.clouds('oscuro', { w: 'A', t0: 0.15, t1: 1, n: 9, W: 80, H: 70, r: 13 });
    eyes(A, span(t, 1, 1.2), p);
  });
/** What is seen of it until the next turn: only its eyes, which blink */
const unseen = (p: Material): OwnMove =>
  ofPieces(2, 31, [], (t, s, A) => {
    s.a.op = 0;
    eyes(A, cl(1 - 5.4 * Math.max(0, Math.sin(t * TAU - 1.2) - 0.85), 0.1), p);
  });
/** The second turn: it comes out next to the other one */
const appearing = (p: Material, other: Material, sounds: Cue[]): OwnMove =>
  ofPieces(1.7, 31, sounds, (t, s, A, D, z) => {
    K.dk(0.75);
    const T = 0.55,
      k = 1 - soft(span(t, 1, 1.45)),
      x = D.x - z * 50;
    s.a.op = span(t, T - 0.14, T - 0.04);
    if (t > T - 0.16) {
      s.a.x += (x - A.x) * k;
      s.a.y += (D.foot - A.foot) * k;
    }
    K.gl('bola', x, D.y, 44 * K.env(0.08, 0.8, 0.2, 0.12), 0, 'oscuro', 1, 1);
    for (let i = 0; i < 3; i++)
      K.ln(
        X.arc(
          x,
          D.y,
          46 * K.env(0.08, 0.85) * (1 + i * 0.15),
          -t * 8 + i * 2,
          -t * 8 + i * 2 + 4,
          0.9,
        ),
        4,
        i % 2 ? p : other,
        1,
        1,
      );
    K.hit(T, 'sombra', { R: 140, star: 80, n: 20, ring: 120, shake: 11, flash: 0.4 });
    K.cuts(p, { t0: T - 0.04, n: 2, gap: 0.05, q: 0.8, dq: 1.4, L: 90, w: 18 });
  });

export default {
  'astral-barrage': ofPieces(
    2.3,
    2215,
    [
      [0.1, 'typeGhost'],
      [1.42, 'explosion'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.85);
      K.wash('sombra', 0.16, 0.1, 2.1);
      for (let i = 0; i < 13; i++) {
        const q = (i / 13) * TAU,
          T = 0.55 + i * 0.05,
          x0 = A.x + Math.cos(q) * 84,
          y0 = A.y - 60 + Math.sin(q) * 40,
          u = inn(span(t, T, T + 0.28));
        if (t > 0.08 + i * 0.02 && u < 1)
          for (let k = 0; k < 4; k++)
            K.F(
              mix(x0, D.x + (rnd(i) - 0.5) * 80, u) - z * k * 6 * u,
              mix(y0, D.y + (rnd(i + 5) - 0.5) * 80, u) - k * 5 * (1 - u),
              12 - k * 2,
              k * 0.2,
              'b',
            );
        if (u >= 1)
          K.sparks(T + 0.28, D.x + (rnd(i) - 0.5) * 80, D.y + (rnd(i + 5) - 0.5) * 80, {
            n: 6,
            R: 36,
            c: 'aural',
            seed: i,
          });
      }
      X.big(1.42, 'aural', { R: 160, star: 70 });
      K.blink(0.85, 1.4, 6);
    },
  ),
  'bitter-malice': ofPieces(
    1.9,
    2321,
    [
      [0.1, 'typeGhost'],
      [0.85, 'impact'],
      [1.15, 'statFall'],
    ],
    () => {
      K.dk(0.75);
      K.jet('sombra', { t0: 0.15, t1: 1, n: 40, r1: 18, amp: 16, spr: 60 });
      K.shots('copo', 'hielo', {
        n: 9,
        t0: 0.2,
        gap: 0.09,
        fl: 0.5,
        r: 10,
        spr: 90,
        spin: 4,
        pop: 0,
      });
      K.hit(0.85, 'sombra', { R: 105, n: 18, star: 40, ring: 90 });
      K.tint('D', 'hielo', 0.5, 0.85, 1.75, 3);
      X.down(1, 'rojo', 1.15, 1.82);
    },
  ),
  grudge: ofPieces(1.8, 323, [[0.05, 'typeGhost']], (t, _s, A) => {
    K.dk(0.8);
    K.aura('sombra', { t0: 0.05, t1: 1.7, size: 18, n: 44, h: 1.6 });
    K.icon('calavera', 'sombra', 0.3, 1.6, { w: 'A', r: 26, dy: -84, mode: 'float' });
    for (let i = 0; i < 5; i++)
      K.ln(
        Array.from({ length: 9 }, (_, k) => [
          A.x + (i - 2) * 26 + Math.sin(k * 0.9 + t * 6 + i) * 8,
          A.foot - k * 14 * out(span(t, 0.2, 0.9)),
        ]),
        3 * K.env(0.2, 1.6),
        'rojo',
        0.8,
        1,
      );
  }),
  'infernal-parade': ofPieces(
    2,
    2520,
    [
      [0.1, 'typeGhost'],
      [0.78, 'impact'],
      [1, 'impact'],
      [1.25, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.8);
      for (let i = 0; i < 9; i++) {
        const u = span(t, 0.1 + i * 0.07, 0.75 + i * 0.07);
        if (u > 0 && u < 1) {
          const x = mix(A.x - z * 60, D.x, u),
            q = mix(A.foot - 20, D.y, u) - Math.abs(Math.sin(u * 12 + i)) * 24;
          for (let k = 0; k < 4; k++)
            K.F(x - z * k * 4, q - k * 9, 13 - k * 2.4, k * 0.2, i % 2 ? 'v' : 'b');
        }
      }
      for (const T of [0.78, 1, 1.25])
        K.hit(T, 'sombra', { star: 30, n: 7, ring: 60, w: [D.x, D.y + (T - 1) * 60] });
    },
  ),
  'last-respects': ofPieces(
    2,
    2595,
    [
      [0.1, 'typeGhost'],
      [0.98, 'explosion'],
    ],
    (t, s, A, D) => {
      K.dk(0.85);
      for (let i = 0; i < 5; i++) {
        const w = out(span(t, 0.1 + i * 0.06, 0.35 + i * 0.06)) * (1 - span(t, 1.6, 1.85));
        K.gl('cruz', A.x + (i - 2) * 40, A.foot - 14, 14 * w, 0.785, 'luz', 1, 1);
      }
      K.rise('bola', 'aural', { t0: 0.3, t1: 1.1, n: 10, r: 8, W: 180, h: 100 });
      for (let i = 0; i < 6; i++) {
        const u = soft(span(t, 0.55 + i * 0.04, 0.92 + i * 0.04));
        if (u > 0 && u < 1)
          s.ghost.push({
            x: (D.x - A.x) * u,
            y: (D.foot - A.foot) * u - 40 * Math.sin(u * Math.PI) - i * 5,
            s: 0.6,
            op: 0.45,
            tint: ['#8a58b8', 0.9],
          });
      }
      K.hit(0.98, 'sombra', { R: 130, star: 70, n: 22, ring: 110, shake: 9, flash: 0.3 });
    },
  ),
  'moongeist-beam': ofPieces(
    2.2,
    1941,
    [
      [0.1, 'typeGhost'],
      [0.76, 'explosion'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.85);
      K.gl('luna', A.x, A.y - 90, 30 * K.env(0.05, 1.6, 0.3, 0.3), 0, 'sombra');
      K.gather('sombra', 0.1, 0.6, { w: [A.x, A.y - 90], R: 90 });
      const f = K.env(0.6, 1.55, 0.08, 0.25);
      if (f > 0) {
        K.ln(
          [
            [A.x, A.y - 90],
            [D.x + z * 100, D.y + 20],
          ],
          24 * f,
          'sombra',
        );
        K.ln(
          [
            [A.x, A.y - 90],
            [D.x + z * 100, D.y + 20],
          ],
          10 * f,
          'psi',
        );
        for (let i = 0; i < 10; i++) {
          const w = (t * 2 + i / 10) % 1;
          K.gl(
            'luna',
            mix(A.x, D.x, w),
            mix(A.y - 90, D.y, w) + Math.sin(w * 14) * 26,
            8 * f,
            w * 9,
            'psi',
          );
        }
      }
      X.big(0.76, 'sombra', { R: 160 });
    },
  ),
  nightmare: ofPieces(2, 279, [[0.1, 'typeGhost']], (_t, s, A, D) => {
    K.dk(0.85);
    K.icon('zeta', 'aural', 0.05, 0.5, { r: 14, dx: 24, dy: -56 });
    s.ghost.push({
      x: D.x - A.x,
      y: D.foot - A.foot - 50 * K.env(0.3, 1.8),
      s: 1.3,
      op: 0.55 * K.env(0.3, 1.8, 0.4, 0.3),
      tint: ['#2c1748', 0.95],
    });
    for (const k of [-1, 1])
      K.gl('ojo', D.x + k * 22, D.y - 74, 15 * K.env(0.5, 1.7), k * 0.3, 'rojo');
    K.sway(0.7, 1.7, 3, 50, 'D');
    K.tint('D', 'sombra', 0.7, 0.5, 1.8, 1);
    K.blink(1, 1.5, 4);
  }),
  'ominous-wind': ofPieces(
    1.9,
    920,
    [
      [0.1, 'typeGhost'],
      [0.85, 'impact'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.7);
      K.winds('sombra', { n: 9, t0: 0.1, t1: 1.6, w: 5, amp: 14 });
      for (let i = 0; i < 7; i++) {
        const u = span(t, 0.15 + i * 0.1, 0.8 + i * 0.1);
        if (u > 0 && u < 1)
          K.gl(
            'mascara',
            mix(z > 0 ? -20 : s.w + 20, D.x, u),
            ((60 + (i % 4) * 34) * s.h) / 238 + Math.sin(u * 9 + i) * 12,
            14,
            Math.sin(u * 6) * 0.4,
            'sombra',
            0.85,
          );
      }
      K.hit(0.85, 'sombra', { R: 95, n: 16, star: 34, ring: 80 });
      K.tint('D', 'sombra', 0.4, 0.85, 1.7);
    },
  ),
  'phantom-force': ofPieces(
    2.2,
    1225,
    [
      [0.1, 'typeGhost'],
      [1.2, 'explosion'],
    ],
    (t, s, A, D) => {
      K.dk(0.8);
      const w = K.env(0.12, 1.15, 0.3, 0.05);
      s.a.op = 1 - w;
      s.a.s *= 1 - 0.5 * w;
      for (let i = 0; i < 3; i++)
        K.ln(
          X.arc(A.x, A.y, (70 - i * 18) * K.env(0.05, 0.7), t * 7 + i * 2, t * 7 + i * 2 + 4, 0.9),
          4,
          i % 2 ? 'rosa' : 'sombra',
        );
      for (let i = 0; i < 3; i++)
        K.ln(
          X.arc(
            D.x,
            D.y - 60,
            (54 - i * 14) * K.env(0.85, 1.5),
            -t * 7 + i * 2,
            -t * 7 + i * 2 + 4,
            0.4,
          ),
          4,
          i % 2 ? 'rosa' : 'sombra',
        );
      if (t > 1.05) {
        const k = 1 - soft(span(t, 1.55, 1.95));
        s.a.x += (D.x - A.x) * k;
        s.a.y += (D.foot - A.foot - 60 * (1 - span(t, 1.05, 1.2)) - 20) * k;
      }
      K.hit(1.2, 'sombra', {
        R: 125,
        star: 72,
        n: 20,
        ring: 110,
        a: 1.57,
        open: 2.4,
        shake: 10,
        flash: 0.35,
      });
    },
  ),
  poltergeist: ofPieces(
    2,
    1985,
    [
      [0.1, 'typeGhost'],
      [0.75, 'volley'],
      [0.93, 'volley'],
      [1.11, 'volley'],
      [1.2, 'explosion'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.75);
      (['tambor', 'reloj', 'bayas', 'candado', 'carta', 'hueso'] as const).forEach((k, i) => {
        const q = (i / 6) * TAU + t * 2,
          u = inn(span(t, 0.55 + i * 0.09, 0.75 + i * 0.09)),
          w = out(span(t, 0.1 + i * 0.04, 0.4 + i * 0.04));
        if (u < 1)
          K.gl(
            k,
            D.x + Math.cos(q) * mix(110, 0, u),
            D.y - 10 + Math.sin(q) * mix(70, 0, u),
            17 * w,
            t * 5,
            i % 2 ? 'sombra' : 'lodo',
          );
        K.hit(0.75 + i * 0.09, 'sombra', {
          w: [D.x + Math.cos(i) * 16, D.y + Math.sin(i) * 16],
          n: 0,
          star: 28 + i * 5,
          ring: 40,
          sp: 6,
          push: 5,
          shake: 4 + i,
        });
      });
    },
  ),
  'shadow-bone': ofPieces(
    1.7,
    1574,
    [
      [0.1, 'typeGhost'],
      [0.62, 'punch'],
      [1, 'statFall'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.65);
      X.R(0.6, { arc: 20 });
      K.strike('hueso', 'sombra', 0.36, 0.62, { r: 38, q: -1.57, dist: 110, rot: 1.2 });
      K.hit(0.62, 'sombra', { star: 58, n: 0, ring: 80, shake: 8 });
      K.flames(D.x, D.foot, 80, 90, 18, 11, K.env(0.62, 1.5, 0.06, 0.3), 5, 'v');
      X.down(1, 'metal', 1, 1.62);
    },
  ),
  'shadow-claw': ofPieces(
    1.6,
    615,
    [
      [0.1, 'typeGhost'],
      [0.46, 'cut'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.65);
      X.R(0.5);
      K.cuts('sombra', { t0: 0.46, n: 3, gap: 0.025, q: 0.95, sep: 28, L: 88, w: 25, len: 0.5 });
      K.hit(0.56, 'sombra', { star: 46, n: 14, ring: 80, R: 95, shake: 7 });
      for (let i = 0; i < 6; i++)
        K.F(
          D.x + (rnd(i) - 0.5) * 70,
          D.y - 40 * span(t, 0.6, 1.2) - rnd(i + 4) * 40,
          10 * K.env(0.55, 1.2),
          0.3,
          'sombra',
        );
    },
  ),
  'shadow-force': ofPieces(
    2.3,
    1057,
    [
      [0.1, 'typeGhost'],
      [1.2, 'cut'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.85);
      s.a.op = 1 - K.env(0.2, 1.12, 0.25, 0.04);
      K.clouds('oscuro', { w: 'A', t0: 0.1, t1: 0.8, n: 9, W: 80, H: 70, r: 14 });
      K.gl('bola', D.x - z * 60, D.y, 40 * K.env(0.75, 1.4, 0.3, 0.15), 0, 'oscuro', 1, 1);
      if (t > 1.05) {
        const k = 1 - soft(span(t, 1.6, 2));
        s.a.x += (D.x - z * 56 - A.x) * k;
        s.a.y += (D.foot - A.foot) * k;
      }
      X.big(1.2, 'sombra', { R: 150, star: 84, ring: 130, shake: 11 });
      K.cuts('sombra', { t0: 1.16, n: 2, gap: 0.05, q: 0.8, dq: 1.4, L: 100, w: 22 });
    },
  ),
  'shadow-sneak': ofPieces(
    1.4,
    783,
    [
      [0.1, 'typeGhost'],
      [0.52, 'punch'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.6);
      const u = inn(span(t, 0.1, 0.48));
      s.a.op = 1 - 0.5 * K.env(0.05, 1.1);
      for (let i = 0; i < 14; i++) {
        const f = u - i * 0.05;
        if (f > 0 && t < 0.6)
          K.F(mix(A.x, D.x + z * 30, f), mix(A.foot, D.foot, f), 15 - i * 0.7, 0.2, 'oscuro', 1);
      }
      K.strike('puno', 'sombra', 0.4, 0.52, { r: 26, q: 1.57, dist: 60 });
      K.hit(0.52, 'sombra', { star: 48, n: 12, a: -1.57, open: 1.6, shake: 6 });
    },
  ),
  'spectral-thief': ofPieces(
    2,
    1804,
    [
      [0.1, 'typeGhost'],
      [0.95, 'impact'],
    ],
    (t, s, A, D) => {
      K.dk(0.75);
      const u = soft(span(t, 0.15, 0.5)),
        k = soft(span(t, 1, 1.45));
      s.ghost.push({
        x: (D.x - A.x) * u * (1 - k),
        y: (D.foot - A.foot) * u * (1 - k),
        op: 0.75 * K.env(0.1, 1.6),
        tint: ['#120a22', 1],
      });
      X.up(2, 'oro', 0.1, 0.6, 'D');
      K.strike('mano', 'sombra', 0.5, 0.62, { r: 26, dist: 40, dy: -50 });
      K.drain('oro', {
        k: 'flecha',
        from: [D.x, D.y - 60],
        n: 3,
        t0: 0.66,
        t1: 0.8,
        r: 13,
        arc: 40,
      });
      X.up(2, 'oro', 1.3, 1.92);
      K.hit(0.95, 'sombra', { R: 110, star: 56, n: 16, ring: 90, shake: 8 });
    },
  ),
  'spirit-shackle': ofPieces(
    1.8,
    1530,
    [
      [0.1, 'typeGhost'],
      [0.7, 'impact'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.65);
      K.shots('flecha', 'sombra', { n: 1, t0: 0.35, fl: 0.33, r: 22, spr: 0, arc: 24, pop: 0 });
      K.hit(0.7, 'sombra', { star: 54, n: 14, ring: 70 });
      const q = K.env(0.8, 1.65);
      for (let i = 0; i < 9; i++)
        K.gl(
          'eslabon',
          D.x + Math.cos((i / 9) * TAU) * 54,
          D.foot - 6 + Math.sin((i / 9) * TAU) * 15,
          11 * q,
          (i / 9) * TAU,
          'sombra',
          1,
          Math.sin((i / 9) * TAU) < 0,
        );
      K.gl('aguja', D.x, D.foot - 14, 20 * q, Math.PI, 'sombra');
    },
  ),
  'trick-or-treat': ofPieces(1.8, 1393, [[0.1, 'typeGhost']], (t, _s, A, D) => {
    K.dk(0.75);
    const u = span(t, 0.15, 0.6);
    K.gl(
      'bola',
      mix(A.mx, D.x, u),
      mix(A.my, D.y, u) - Math.sin(u * Math.PI) * 50,
      20 * (1 - span(t, 0.6, 0.66)) * span(t, 0.05, 0.15),
      0,
      'lucha',
    );
    K.icon('mascara', 'lucha', 0.62, 1.65, { r: 34 });
    for (let i = 0; i < 7; i++) {
      const q = (i / 7) * TAU,
        k = out(span(t, 0.65, 1.2));
      if (t > 0.65 && t < 1.5)
        K.gl(
          i % 2 ? 'bayas' : 'estrella',
          D.x + Math.cos(q) * 80 * k,
          D.y + Math.sin(q) * 60 * k,
          11 * (1 - span(t, 1.2, 1.5)),
          t * 4,
          (['rosa', 'oro', 'cura'] as const)[i % 3],
        );
    }
    K.tint('D', 'sombra', 0.5, 0.7, 1.7);
  }),
  'shadow-force:1': vanishing('sombra', 'rojo', false, [
    [0.1, 'typeGhost'],
    [0.4, 'moveFailed'],
  ]),
  'shadow-force:wait': unseen('sombra'),
  'shadow-force:2': appearing('sombra', 'rojo', [
    [0.05, 'typeGhost'],
    [0.55, 'cut'],
  ]),
  'phantom-force:1': vanishing('psi', 'sombra', true, [
    [0.1, 'typeGhost'],
    [0.4, 'moveFailed'],
  ]),
  'phantom-force:wait': unseen('psi'),
  'phantom-force:2': appearing('psi', 'sombra', [
    [0.05, 'typeGhost'],
    [0.55, 'cut'],
  ]),
  'nightmare:n': ofPieces(
    1.1,
    31,
    [
      [0.03, 'typeGhost'],
      [0.35, 'damage'],
    ],
    (_t, s, A, D) => {
      K.dk(0.55);
      s.ghost.push({
        x: D.x - A.x,
        y: D.foot - A.foot - 40 * K.env(0.05, 1),
        s: 1.2,
        op: 0.5 * K.env(0.05, 1),
        tint: ['#2c1748', 0.95],
      });
      for (const k of [-1, 1])
        K.gl('ojo', D.x + k * 20, D.y - 66, 13 * K.env(0.1, 0.95), k * 0.3, 'rojo');
      K.blink(0.35, 0.85, 3);
    },
  ),
} satisfies Record<string, OwnMove>;
