import { Cue, Draw, OwnMove } from '../frame';
import { go } from '../kit';
import { inn, mix, out, soft, span } from '../maths';
import type { Material } from '../palettes';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';
import { part, unleashed } from './turns';

/** The shadow on the ground of who is up in the air, of a size [k] */
const shadow = (x: number, foot: number, k: number, t: number): void => {
  for (let i = 0; i < 7; i++)
    K.F(
      x + (i - 3) * 9,
      foot - 2,
      (9 - Math.abs(i - 3) * 1.6) * k * (1 + 0.08 * Math.sin(t * 5)),
      0.3,
      'oscuro',
      1,
    );
};
/** The wind that passes by where it went up: [phase] of its sway, [u] of its life and [e] of its strength */
const breeze = (p: Material, x: number, phase: number, u: (i: number) => number, e = 1): void => {
  for (let i = 0; i < 3; i++) {
    const y = 20 + i * 14 + Math.sin(phase + i) * 6;
    K.ln(
      [
        [x - 50 + i * 40, y],
        [x - 10 + i * 40, y],
      ],
      3 * Math.sin(Math.PI * u(i)) * e,
      p,
    );
  }
};
/** Goes up out of sight; [crouch] first */
const takeOff = (p: Material, sounds: Cue[], crouch = false): OwnMove =>
  part(1.2, sounds, (t, s, A) => {
    K.dk(0.2 * (1 - span(t, 0.8, 1.2)) + 0.0001, 9);
    if (crouch) K.size('A', 0.84, 0.02, 0.3);
    s.a.y -= 300 * inn(span(t, 0.25, 0.7));
    s.a.op = t > 0.72 ? 0 : 1;
    K.rings(p, { w: [A.x, A.foot - 4], t0: 0.28, n: 2, sq: 0.3 });
    K.winds(p, { t0: 0.2, t1: 0.9, n: 5 });
    K.clouds('arena', { w: [A.x, A.foot - 4], t0: 0.28, t1: 0.9, n: 6, H: 6, r: 10 });
    shadow(A.x, A.foot, 0.8 * span(t, 0.3, 1.2), t);
    if (t > 1) breeze(p, A.x, 0, (i) => i / 3, span(t, 1, 1.2));
  });
/** Up there, until its next turn */
const inTheAir = (p: Material): OwnMove =>
  part(2, [], (t, s, A) => {
    s.a.op = 0;
    shadow(A.x + Math.sin(t * Math.PI) * 14, A.foot, 0.8, t);
    breeze(p, A.x, t * Math.PI, (i) => (t * 0.5 + i / 3) % 1);
  });
/** Falls on the other one and goes back; [more] is what only that move has */
const plunge = (p: Material, more: Draw): OwnMove =>
  part(
    1.7,
    [
      [0.05, 'typeFlying'],
      [0.6, 'explosion'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.25);
      const f = inn(span(t, 0.1, 0.6)),
        k = soft(span(t, 1, 1.45));
      s.a.y = (-280 * (1 - f) + (D.foot - A.foot) * f) * (1 - k);
      s.a.x = z * (Math.abs(D.x - A.x) - 30) * (1 - k);
      if (t < 0.6) shadow(D.x, D.foot, span(t, 0.05, 0.6), t);
      K.hit(0.6, p, { R: 115, star: 66, n: 14, ring: 100, shake: 9, a: 1.57, open: 2.6 });
      more(t, s, A, D, z);
    },
  );

const MOVES: Record<string, OwnMove> = {
  acrobatics: ofPieces(
    1.7,
    1269,
    [
      [0.1, 'typeFlying'],
      [0.46, 'blow'],
      [0.66, 'blow'],
      [0.86, 'blow'],
      [1.04, 'blow'],
    ],
    (t, s, _A, D) => {
      K.dk(0.3);
      X.R(0.4, { stay: 0.75, arc: 60 });
      const u = K.env(0.4, 1.15, 0.05, 0.1);
      s.a.x += Math.sin(t * 19) * 56 * u;
      s.a.y -= Math.abs(Math.cos(t * 13)) * 44 * u;
      s.a.rot += t * 16 * u;
      K.ghosts(0.3, 1.1, 3, 18, 'viento');
      [0.46, 0.66, 0.86, 1.04].forEach((T, i) =>
        K.hit(T, i % 2 ? 'viento' : 'aural', {
          w: [D.x + (i % 2 ? 26 : -26), D.y + (i - 1.5) * 20],
          n: 0,
          star: 34,
          ring: 40,
          sp: 8,
          push: 6,
        }),
      );
    },
  ),
  aeroblast: ofPieces(
    2,
    553,
    [
      [0, 'charge'],
      [0.52, 'typeFlying'],
      [0.7, 'explosion'],
    ],
    (t, _s, A, D) => {
      K.dk(0.5);
      K.gather('viento', 0.05, 0.5, { w: 'M', R: 110 });
      K.beam('viento', 0.52, 1.45, { w: 15, amp: 8, wave: 4, over: 90 });
      for (let i = 0; i < 18; i++) {
        const w = i / 18,
          f = K.env(0.52, 1.45),
          Q = w * 14 - t * 22;
        K.ln(
          X.arc(mix(A.mx, D.x, w), mix(A.my, D.y, w), 14 + w * 24, Q, Q + 2.4, 1, 6),
          3.4 * f,
          i % 2 ? 'aural' : 'luz',
        );
      }
      X.big(0.7, 'viento', { n: 16, star: 0 });
    },
  ),
  'beak-blast': ofPieces(
    2.1,
    1680,
    [
      [0.05, 'typeFlying'],
      [1.05, 'sting'],
    ],
    () => {
      K.dk(0.5);
      K.tint('A', 'rojo', 0.5, 0.05, 0.9);
      K.gather('oro', 0.05, 0.75, { w: 'M', R: 70, n: 20 });
      K.lz('M', 'lucha', 90, K.env(0.1, 1));
      X.R(1.03, { in: 0.22 });
      K.strike('cuerno', 'lucha', 0.86, 1.05, { r: 38, dist: 120, face: 0 });
      X.fh(1.05, 115, { shake: 8, flash: 0.35 });
    },
  ),
  'bleakwind-storm': ofPieces(
    2.2,
    2246,
    [
      [0.1, 'typeFlying'],
      [1.3, 'impact'],
    ],
    () => {
      K.dk(0.55);
      K.tornado('viento', { t0: 0.15, t1: 2, R0: 26, R1: 88, h: 1.6, turns: 4 });
      K.tornado('hielo', { t0: 0.3, t1: 1.9, R0: 16, R1: 58, h: 1.4, n: 36, k: 'copo', r: 9 });
      K.winds('aural', { n: 9, t0: 0.2, t1: 1.8, w: 3 });
      K.hit(0.7, 'hielo', { star: 0, n: 0, ring: 100, sp: 20 });
      K.hit(1.3, 'hielo', { star: 50, n: 14, ring: 120 });
    },
  ),
  bounce: ofPieces(
    2.2,
    597,
    [
      [0.1, 'typeFlying'],
      [1.08, 'explosion'],
    ],
    (t, s, A, D) => {
      K.dk(0.25);
      const u = span(t, 0.3, 1.08),
        k = soft(span(t, 1.45, 1.85));
      K.size('A', 0.82, 0.05, 0.32);
      go(s, inn(u) * (1 - k), 0, 14);
      s.a.y -= 210 * Math.sin(Math.PI * u);
      K.rings('viento', { w: [A.x, A.foot - 4], t0: 0.3, n: 2, sq: 0.3 });
      K.hit(1.08, 'oro', { R: 90, star: 60, ring: 90, n: 8, shake: 9 });
      s.d.s *= 1 - 0.24 * K.env(1.08, 1.4, 0.04, 0.2);
      K.rings('viento', { w: [D.x, D.foot - 4], t0: 1.08, n: 2, sq: 0.3 });
    },
  ),
  chatter: ofPieces(
    1.8,
    902,
    [
      [0.1, 'typeFlying'],
      [0.75, 'impact'],
    ],
    () => {
      K.dk(0.25);
      for (const T of [0.1, 0.35, 0.6]) K.hop(T, T + 0.2, 10);
      K.shots('nota', 'rosa', { n: 5, t0: 0.15, gap: 0.15, fl: 0.45, r: 12, face: 0, spr: 70 });
      K.shots('aviso', 'oro', { n: 4, t0: 0.22, gap: 0.16, fl: 0.42, r: 10, face: 0, spr: 90 });
      K.hit(0.75, 'rosa', { n: 0, star: 40, ring: 60 });
      K.orbit('espiral', 'oro', { w: 'D', n: 3, R: 40, r: 9, dy: -58, sq: 0.3, t0: 0.9, t1: 1.75 });
    },
  ),
  defog: ofPieces(
    1.8,
    703,
    [
      [0, 'typeFlying'],
      [1.05, 'statFall'],
    ],
    () => {
      K.dk(0.12);
      K.clouds('viento', { w: 'C', t0: -0.3, t1: 1.1, n: 16, W: 500, H: 110, r: 19 });
      K.winds('luz', { n: 11, t0: 0.3, t1: 1.6, w: 4, len: 0.4 });
      K.hop(0.2, 0.5, 12);
      X.down(1, 'aural', 1.05, 1.7);
    },
  ),
  'dragon-ascent': ofPieces(
    2.3,
    1636,
    [
      [0.1, 'typeFlying'],
      [1.08, 'explosion'],
      [1.55, 'statFallLow'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.7);
      const u = out(span(t, 0.1, 0.5)),
        f = inn(span(t, 0.82, 1.08)),
        k = soft(span(t, 1.45, 1.9));
      s.a.y = (-230 * u * (1 - f) + (D.foot - A.foot) * f) * (1 - k);
      s.a.x = z * (Math.abs(D.x - A.x) - 20) * f * (1 - k);
      if (t > 0.1 && t < 1.1) {
        const [x, q] = K.pos('A');
        for (let i = 0; i < 24; i++)
          K.F(
            x - z * i * 7 * f,
            q - i * 9 * (f > 0 ? 1 : -1),
            22 - i * 0.8,
            i / 26,
            i % 2 ? 'cura' : 'dragon',
          );
      }
      X.big(1.08, 'cura', { R: 170, ring: 150 });
      K.tornado('viento', { t0: 1.1, t1: 2, R1: 80, n: 40 });
      X.down(2, 'metal', 1.55, 2.2, 'A');
    },
  ),
  'dual-wingbeat': ofPieces(
    1.7,
    2047,
    [
      [0.1, 'typeFlying'],
      [0.52, 'punch'],
      [0.88, 'punch'],
    ],
    () => {
      K.dk(0.3);
      X.R(0.46, { stay: 0.6 });
      K.strike('ala', 'viento', 0.36, 0.52, { r: 34, dist: 70, q: -2.2 });
      K.strike('ala', 'aural', 0.72, 0.88, { r: 40, dist: 70, q: 2.2 });
      K.hit(0.52, 'viento', { star: 44, n: 6 });
      K.hit(0.88, 'aural', { star: 58, n: 12, ring: 90, shake: 7 });
    },
  ),
  'floaty-fall': ofPieces(
    2,
    1848,
    [
      [0.1, 'typeFlying'],
      [0.93, 'impact'],
    ],
    (t, s) => {
      K.dk(0.2);
      const u = span(t, 0.1, 0.93),
        k = soft(span(t, 1.3, 1.7));
      go(s, soft(u) * (1 - k), 0, 14);
      s.a.y -= 130 * Math.sin(Math.PI * u);
      for (let i = 0; i < 4; i++) {
        const [x, q] = K.pos('A');
        if (t < 0.95 && t > 0.1)
          K.gl(
            'burbuja',
            x + (i - 1.5) * 20,
            q - 62 - (i % 3) * 10,
            13,
            0,
            (['rojo', 'oro', 'aural', 'cura'] as const)[i],
          );
      }
      K.hit(0.93, 'viento', { star: 58, ring: 90, n: 10 });
      K.rain('estrella', 'oro', { t0: 0.95, t1: 1.3, n: 7, r: 8, fl: 0.4, spin: 4, pop: 0, h: 40 });
    },
  ),
  fly: ofPieces(
    2.3,
    93,
    [
      [0.1, 'typeFlying'],
      [1.18, 'impact'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.25);
      const u = out(span(t, 0.1, 0.5)),
        d1 = inn(span(t, 0.85, 1.18)),
        k = soft(span(t, 1.5, 1.95));
      s.a.y = -260 * u * (1 - d1) * (1 - k);
      s.a.x = z * (Math.abs(D.x - A.x) - 40) * d1 * (1 - k);
      s.a.y += (D.foot - A.foot) * d1 * (1 - k);
      K.winds('viento', { t0: 0.1, t1: 0.8, n: 5 });
      K.hit(1.18, 'viento', { R: 110, star: 64, n: 14, ring: 100, shake: 8 });
      K.rain('pluma', 'luz', { t0: 1.15, t1: 1.6, n: 9, r: 9, fl: 0.5, spin: 3, pop: 0, h: 60 });
    },
  ),
  'mirror-move': ofPieces(1.8, 478, [[0.1, 'typeFlying']], (_t, _s, A, _D, z) => {
    K.dk(0.35);
    const q = K.env(0.1, 1.6, 0.25, 0.2);
    for (let i = 0; i < 6; i++)
      K.ln(
        [
          [A.x + z * (50 + i * 5), A.y - 58 + i * 2],
          [A.x + z * (50 + i * 5), A.y + 50 - i * 2],
        ],
        4 * q,
        i % 2 ? 'aural' : 'luz',
        0.8,
      );
    K.rings('viento', { w: 'D', t0: 0.2, n: 2, R0: 60, R1: 20 });
    K.rings('viento', { w: 'A', t0: 0.7, n: 3 });
    K.rise('pluma', 'viento', { t0: 0.6, n: 9, r: 9, spin: 2 });
  }),
  'oblivion-wing': ofPieces(
    2.2,
    1499,
    [
      [0, 'charge'],
      [0.55, 'typeFlying'],
      [0.72, 'impact'],
    ],
    (_t, _s, A) => {
      K.dk(0.7);
      const u = K.env(0.08, 1.6, 0.3, 0.3);
      for (const q of [-1, 1])
        K.gl('ala', A.x + q * 62, A.y - 24, 46 * u, q * 0.3, 'rojo', 1, 1, q);
      K.beam('rojo', 0.55, 1.4, { w: 14, amp: 5 });
      K.beam('sombra', 0.6, 1.35, { w: 6, amp: 9 });
      K.hit(0.72, 'rojo', { R: 110, n: 20, star: 0, ring: 100, flash: 0.35 });
      K.drain('rojo', { n: 14, t0: 1.05, t1: 1.6, r: 8 });
    },
  ),
  'sky-drop': ofPieces(
    2.3,
    1070,
    [
      [0.1, 'typeFlying'],
      [1.43, 'explosion'],
    ],
    (t, s, _A, D) => {
      K.dk(0.3);
      const go1 = inn(span(t, 0.1, 0.4)),
        u = out(span(t, 0.45, 0.85)),
        f = inn(span(t, 1.15, 1.43)),
        k = soft(span(t, 1.75, 2.15));
      go(s, go1 * (1 - k), 0, 10);
      const Y = -190 * u * (1 - f);
      s.a.y += Y;
      s.d.y += Y;
      K.hit(1.43, 'viento', {
        a: -1.57,
        open: 2.6,
        R: 130,
        n: 20,
        star: 66,
        ring: 110,
        shake: 11,
        flash: 0.3,
      });
      K.clouds('arena', { w: [D.x, D.foot - 4], t0: 1.43, t1: 2.2, n: 9, W: 170, H: 8, r: 13 });
      K.winds('viento', { t0: 0.45, t1: 1, n: 4 });
    },
  ),
  'beak-blast:1': part(
    1.2,
    [
      [0.03, 'typeFlying'],
      [0.15, 'charge'],
    ],
    () => {
      K.dk(0.4);
      K.tint('A', 'rojo', 0.5, 0.1, 1.1);
      K.gather('oro', 0.05, 1, { w: 'M', R: 70, n: 20 });
      K.lz('M', 'lucha', 90, K.env(0.1, 1.1));
    },
  ),
  'bounce:1': takeOff(
    'oro',
    [
      [0.05, 'jump'],
      [0.3, 'typeFlying'],
    ],
    true,
  ),
  'bounce:wait': inTheAir('oro'),
  'bounce:2': plunge('oro', (_t, s, _A, D) => {
    s.d.s *= 1 - 0.24 * K.env(0.6, 0.95, 0.04, 0.2);
    K.rings('oro', { w: [D.x, D.foot - 4], t0: 0.6, n: 2, sq: 0.3 });
  }),
  'fly:1': takeOff('viento', [
    [0.28, 'jump'],
    [0.4, 'typeFlying'],
  ]),
  'fly:wait': inTheAir('viento'),
  'fly:2': plunge('viento', () =>
    K.rain('pluma', 'luz', { t0: 0.6, t1: 1, n: 9, r: 9, fl: 0.5, spin: 3, pop: 0, h: 60 }),
  ),
  'sky-drop:1': part(
    1.4,
    [
      [0.38, 'blow'],
      [0.5, 'typeFlying'],
    ],
    (t, s, _A, D) => {
      K.dk(0.2 * (1 - span(t, 1, 1.4)) + 0.0001, 9);
      const k = inn(span(t, 0.08, 0.38)),
        u = inn(span(t, 0.5, 0.95));
      go(s, k, 0, 10);
      s.a.y -= 330 * u;
      s.d.y -= 330 * u;
      if (t > 0.97) {
        s.a.op = 0;
        s.d.op = 0;
      }
      K.winds('viento', { t0: 0.45, t1: 1.1, n: 5 });
      K.clouds('arena', { w: [D.x, D.foot], t0: 0.5, t1: 1.1, n: 6, H: 6, r: 10 });
      shadow(D.x, D.foot, span(t, 0.6, 1.4), t);
    },
  ),
  'sky-drop:wait': part(2, [], (t, s, _A, D) => {
    s.a.op = 0;
    s.d.op = 0;
    shadow(D.x + Math.sin(t * Math.PI) * 12, D.foot, 1, t);
  }),
  'sky-drop:2': part(
    1.8,
    [
      [0.05, 'typeFlying'],
      [0.6, 'explosion'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.3);
      const f = inn(span(t, 0.1, 0.6)),
        k = soft(span(t, 1.05, 1.5));
      s.a.x = z * (Math.abs(D.x - A.x) - 10) * (1 - k);
      s.a.y = (-330 * (1 - f) + D.foot - A.foot) * (1 - k);
      s.d.y = -330 * (1 - f);
      if (t < 0.6) shadow(D.x, D.foot, 1, t);
      K.hit(0.6, 'viento', {
        a: -1.57,
        open: 2.6,
        R: 130,
        n: 20,
        star: 66,
        ring: 110,
        shake: 11,
        flash: 0.3,
      });
      K.clouds('arena', { w: [D.x, D.foot], t0: 0.6, t1: 1.6, n: 9, W: 170, H: 8, r: 13 });
    },
  ),
};
MOVES['beak-blast:2'] = unleashed(MOVES['beak-blast'], 0.72, [
  [0.05, 'typeFlying'],
  [1.05, 'sting'],
]);

export default MOVES;
