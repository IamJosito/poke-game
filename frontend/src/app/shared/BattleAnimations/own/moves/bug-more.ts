import type { OwnMove } from '../frame';
import { go } from '../kit';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';

export default {
  'attack-order': ofPieces(
    1.9,
    1194,
    [
      [0.1, 'typeBug'],
      [0.72, 'impact'],
      [0.92, 'impact'],
      [1.12, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.45);
      K.icon('mano', 'oro', 0.05, 0.5, { w: 'A', r: 15, dx: z * 34, dy: -50 });
      for (let i = 0; i < 26; i++) {
        const u = (t - 0.2 - rnd(i) * 0.35) / 0.5;
        if (u > 0 && u < 1) {
          K.gl(
            'ala',
            mix(A.x - z * 40, D.x, u) + Math.sin(u * 9 + i) * 16,
            mix(A.y - 60 + rnd(i + 3) * 90, D.y + (rnd(i + 6) - 0.5) * 60, u),
            9,
            Math.sin(t * 40 + i) * 0.6,
            i % 3 ? 'bicho' : 'oro',
            1,
            i % 2,
          );
        }
      }
      for (const T of [0.72, 0.92, 1.12])
        K.hit(T, 'bicho', { star: 34, n: 8, ring: 60, w: [D.x + (T - 0.92) * 60, D.y] });
    },
  ),
  'defend-order': ofPieces(
    1.7,
    1331,
    [
      [0.1, 'typeBug'],
      [0.85, 'statRiseHigh'],
    ],
    (t, _s, A) => {
      K.dk(0.35);
      for (let i = 0; i < 32; i++) {
        const q = (i / 32) * TAU * 2 + t * 5,
          R1 = mix(130, 56, out(span(t, 0.05, 0.6)));
        K.gl(
          'ala',
          A.x + Math.cos(q) * R1,
          A.y - 50 + (i % 6) * 20 + Math.sin(q) * 14,
          8 * K.env(0.05, 1.5),
          Math.sin(t * 40 + i) * 0.6,
          i % 3 ? 'bicho' : 'oro',
          1,
          Math.sin(q) < 0,
        );
      }
      K.icon('escudo', 'bicho', 0.5, 1.5, { w: 'A', r: 26 });
      X.up(2, 'metal', 0.85, 1.62);
    },
  ),
  'first-impression': ofPieces(
    1.4,
    2414,
    [
      [0.1, 'typeBug'],
      [0.42, 'cut'],
    ],
    () => {
      K.dk(0.45);
      K.ghosts(0.14, 0.46, 4, 28, 'bicho');
      X.R(0.4, { in: 0.16, back: 0, stay: 0.35 });
      K.cuts('bicho', { t0: 0.36, n: 2, gap: 0, q: 0.8, dq: 1.55, L: 90, w: 20, c: 0 });
      K.hit(0.42, 'bicho', { star: 74, n: 12, ring: 100, flash: 0.35, shake: 9 });
      K.icon('aviso', 'rojo', 0.5, 1.1, { r: 17, dy: -62 });
    },
  ),
  'heal-order': ofPieces(
    1.8,
    1406,
    [
      [0.1, 'typeBug'],
      [0.8, 'healing'],
    ],
    (t, _s, A) => {
      K.dk(0.25);
      for (let i = 0; i < 18; i++) {
        const u = span(t, 0.1 + rnd(i) * 0.3, 0.7 + rnd(i) * 0.3),
          q = rnd(i + 4) * TAU;
        if (u > 0 && u < 1)
          K.gl(
            'ala',
            A.x + Math.cos(q) * 150 * (1 - u),
            A.y + Math.sin(q) * 100 * (1 - u),
            8,
            Math.sin(t * 40 + i) * 0.6,
            'bicho',
          );
      }
      K.rain('gota', 'oro', { w: 'A', t0: 0.5, t1: 1.1, n: 10, r: 8, slant: 0, h: 50, W: 70 });
      K.heal(0.8, 1.75);
    },
  ),
  infestation: ofPieces(
    1.9,
    2122,
    [
      [0.1, 'typeBug'],
      [0.75, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.5);
      for (let i = 0; i < 34; i++) {
        const u = out(span(t, 0.1 + rnd(i) * 0.3, 0.7 + rnd(i) * 0.3)),
          q = rnd(i + 2) * TAU + t * 7,
          w = 1 - span(t, 1.5, 1.8);
        K.gl(
          'semilla',
          mix(A.x, D.x + Math.cos(q) * 48, u),
          mix(A.foot, D.y + Math.sin(q) * 46, u),
          (t > 0.1 ? 6 : 0) * w,
          q,
          i % 3 ? 'oscuro' : 'bicho',
          1,
          Math.sin(q) < 0,
        );
      }
      K.blink(0.8, 1.6, 4);
      K.hit(0.75, 'bicho', { star: 26, n: 6, ring: 50 });
    },
  ),
  lunge: ofPieces(
    1.5,
    2347,
    [
      [0.1, 'typeBug'],
      [0.5, 'heavyBlow'],
      [0.8, 'statFall'],
    ],
    (_t, _s, _A, _D, z) => {
      K.dk(0.35);
      K.size('A', 0.84, 0.02, 0.26);
      X.R(0.48, { in: 0.22, arc: 34, back: 14 });
      K.hit(0.5, 'bicho', { star: 58, n: 12, ring: 80, a: z > 0 ? 0 : Math.PI, open: 2, shake: 8 });
      X.down(1, 'rojo', 0.8, 1.42);
    },
  ),
  'pollen-puff': ofPieces(
    1.7,
    2396,
    [
      [0.1, 'typeBug'],
      [0.7, 'impact'],
    ],
    () => {
      K.dk(0.3);
      K.ball('oro', 0.28, 0.7, { r: 24, k: 'flor', arc: 60, tail: 3, spin: 5 });
      K.hit(0.7, 'oro', { R: 110, n: 18, star: 50, ring: 90 });
      K.rain('bola', 'oro', { t0: 0.74, t1: 1.25, n: 18, r: 4, slant: 0, h: 40, fl: 0.5, pop: 0 });
    },
  ),
  pounce: ofPieces(
    1.6,
    2789,
    [
      [0.1, 'typeBug'],
      [0.6, 'heavyBlow'],
      [0.9, 'statFall'],
    ],
    (_t, s) => {
      K.dk(0.3);
      K.hop(0.05, 0.22, 12);
      X.R(0.6, { in: 0.34, arc: 84 });
      K.hit(0.6, 'bicho', { a: 1.57, open: 2.4, star: 50, n: 10, ring: 70, shake: 7 });
      s.d.y += 10 * K.env(0.6, 0.95, 0.03, 0.2);
      X.down(1, 'aural', 0.9, 1.52);
    },
  ),
  powder: ofPieces(1.7, 1830, [[0.1, 'typeBug']], (_t, _s, _A, D) => {
    K.dk(0.3);
    K.clouds('oro', { from: 'M', t0: 0.1, t1: 1.5, n: 10, r: 10 });
    K.clouds('lucha', { from: 'M', t0: 0.16, t1: 1.5, n: 7, r: 9 });
    for (let i = 0; i < 10; i++)
      K.gl(
        'chispa',
        D.x + (rnd(i) - 0.5) * 100,
        D.y + (rnd(i + 4) - 0.5) * 80,
        9 * K.env(0.5 + i * 0.05, 0.8 + i * 0.05),
        0,
        'oro',
      );
  }),
  'signal-beam': ofPieces(
    1.8,
    889,
    [
      [0.1, 'typeBug'],
      [0.62, 'impact'],
      [0.95, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.55);
      for (let i = 0; i < 14; i++) {
        const T = 0.2 + i * 0.055,
          u = span(t, T, T + 0.36);
        if (u > 0 && u < 1) {
          const x = mix(A.mx, D.x, u),
            q = mix(A.my, D.y, u),
            c1 = (['rojo', 'bicho', 'aural', 'rosa'] as const)[i % 4];
          K.ln(
            [
              [x - z * 14, q - 4],
              [x + z * 14, q + 2],
            ],
            13,
            c1,
          );
        }
      }
      K.hit(0.62, 'rosa', { star: 46, n: 8, ring: 70 });
      K.hit(0.95, 'bicho', { star: 46, n: 8, ring: 80 });
      K.orbit('espiral', 'oro', { w: 'D', n: 2, R: 38, r: 8, dy: -58, sq: 0.3, t0: 1, t1: 1.72 });
    },
  ),
  'silk-trap': ofPieces(1.8, 2745, [[0.1, 'typeBug']], (t, _s, A, _D, z) => {
    K.dk(0.35);
    const u = out(span(t, 0.1, 0.5)),
      w = 1 - span(t, 1.45, 1.7),
      x = A.x + z * 56;
    for (let i = 0; i < 8; i++) {
      const q = (i / 8) * TAU;
      K.ln(
        [
          [x, A.y],
          [x + Math.cos(q) * 30 * u, A.y + Math.sin(q) * 66 * u],
        ],
        2.6 * w,
        'luz',
      );
    }
    for (const f of [0.35, 0.7, 1])
      K.ln(X.arc(x, A.y, 30 * u * f, 0, TAU, 2.2, 8), 2.6 * w, f < 0.5 ? 'rosa' : 'luz');
    K.rings('luz', { w: [x, A.y], t0: 0.45, n: 2, R1: 80 });
  }),
  'silver-wind': ofPieces(
    1.8,
    752,
    [
      [0.1, 'typeBug'],
      [0.8, 'impact'],
    ],
    () => {
      K.dk(0.45);
      K.winds('metal', { n: 9, t0: 0.1, t1: 1.5, w: 4, amp: 12 });
      K.shots('escudo', 'metal', {
        n: 16,
        t0: 0.15,
        gap: 0.05,
        fl: 0.5,
        r: 8,
        spr: 120,
        spin: 7,
        pop: 0.4,
      });
      K.hit(0.8, 'metal', { R: 95, star: 40, n: 0, sp: 18, ring: 80 });
    },
  ),
  'skitter-smack': ofPieces(
    1.7,
    2732,
    [
      [0.1, 'typeBug'],
      [0.7, 'impact'],
      [1, 'statFall'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.35);
      const u = span(t, 0.1, 0.55);
      if (u < 1) {
        s.a.x += z * (Math.abs(D.x - A.x) + 40) * soft(u);
        s.a.y += (D.foot - A.foot) * soft(u) + Math.sin(t * 60) * 2;
      } else {
        const k = soft(span(t, 1, 1.4));
        s.a.x += z * (Math.abs(D.x - A.x) + 40) * (1 - k);
        s.a.y += (D.foot - A.foot) * (1 - k);
      }
      K.clouds('arena', {
        w: [mix(A.x, D.x, u), mix(A.foot, D.foot, u)],
        t0: 0.1,
        t1: 0.8,
        n: 6,
        H: 6,
        W: 60,
        r: 9,
      });
      K.hit(0.7, 'bicho', { star: 56, n: 10, ring: 70, push: -14, shake: 7 });
      X.down(1, 'rosa', 1, 1.62);
    },
  ),
  'spider-web': ofPieces(1.8, 447, [[0.05, 'typeBug']], (t, _s, _A, D) => {
    K.dk(0.35);
    const u = out(span(t, 0.15, 0.6)),
      w = 1 - span(t, 1.45, 1.7),
      k = 78 * u;
    for (let i = 0; i < 9; i++) {
      const q = (i / 9) * TAU;
      K.ln(
        [
          [D.x, D.y],
          [D.x + Math.cos(q) * k, D.y + Math.sin(q) * k * 0.9],
        ],
        2.6 * w,
        'luz',
      );
    }
    for (const f of [0.3, 0.55, 0.8, 1])
      K.ln(X.arc(D.x, D.y, k * f, 0, TAU, 0.9, 9), 2.4 * w, 'luz');
    K.jet('luz', { t0: 0.05, t1: 0.4, r0: 3, r1: 5, n: 20, spr: 10 });
    K.icon('eslabon', 'luz', 0.85, 1.7, { r: 15, dy: 50 });
  }),
  steamroller: ofPieces(
    1.9,
    1711,
    [
      [0.1, 'typeBug'],
      [0.82, 'explosion'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.4);
      const u = span(t, 0.15, 1.05),
        k = soft(span(t, 1.2, 1.6));
      go(s, u * 1.1 * (1 - k), 0, 0);
      s.a.rot = z * u * 13 * (1 - k);
      K.size('A', 0.9, 0.1, 1.3);
      const [x] = K.pos('A'),
        q = K.foot('A')[1];
      K.clouds('arena', { w: [x - z * 40, q - 4], t0: 0.2, t1: 1.3, n: 6, H: 6, W: 60, r: 10 });
      for (let i = 0; i < 8; i++) {
        const w = (i / 8) * TAU + u * 13 * z;
        K.gl(
          'pua',
          x + Math.cos(w) * 52,
          K.pos('A')[1] + Math.sin(w) * 52,
          11 * K.env(0.15, 1.15),
          w + 1.57,
          'bicho',
        );
      }
      K.hit(0.82, 'bicho', { star: 60, n: 10, ring: 80, shake: 9 });
      s.d.s *= 1 - 0.25 * K.env(0.82, 1.2, 0.05, 0.2);
    },
  ),
  'sticky-web': ofPieces(1.9, 1817, [[0.1, 'typeBug']], (t, _s, _A, D) => {
    K.dk(0.35);
    K.shots('bola', 'luz', {
      n: 4,
      t0: 0.1,
      gap: 0.08,
      fl: 0.4,
      r: 9,
      arc: 50,
      to: [D.x, D.foot],
      spr: 120,
      pop: 0,
    });
    const u = out(span(t, 0.5, 0.95)),
      w = 1 - span(t, 1.6, 1.85);
    for (let i = 0; i < 10; i++) {
      const q = (i / 10) * TAU;
      K.ln(
        [
          [D.x, D.foot - 2],
          [D.x + Math.cos(q) * 104 * u, D.foot - 2 + Math.sin(q) * 28 * u],
        ],
        2.6 * w,
        'luz',
        1,
        Math.sin(q) < 0,
      );
    }
    for (const f of [0.35, 0.65, 1])
      K.ln(X.arc(D.x, D.foot - 2, 104 * u * f, 0, TAU, 0.27, 10), 2.4 * w, 'luz');
  }),
  'struggle-bug': ofPieces(
    1.7,
    1605,
    [
      [0.1, 'typeBug'],
      [0.7, 'impact'],
      [1, 'statFall'],
    ],
    (t, s) => {
      K.dk(0.3);
      K.sway(0.05, 1.2, 7, 34);
      s.a.rot = Math.sin(t * 30) * 0.22 * K.env(0.05, 1.2);
      K.rings('bicho', { t0: 0.15, n: 5, gap: 0.15, R1: 250, len: 0.6, sq: 0.6 });
      K.hit(0.7, 'bicho', { star: 42, n: 12, ring: 60 });
      X.down(1, 'rosa', 1, 1.65);
    },
  ),
  'tail-glow': ofPieces(
    1.7,
    553,
    [
      [0.1, 'typeBug'],
      [0.85, 'statRiseHigh'],
    ],
    (t, _s, A, _D, z) => {
      K.dk(0.6);
      const k = 0.5 + 0.5 * Math.sin(t * 12),
        x = A.x - z * 42,
        q = A.y + 14;
      K.gl('bola', x, q, 17 * K.env(0.05, 1.5) * (0.8 + 0.4 * k), 0, 'bicho');
      K.lz([x, q], 'bicho', 170, K.env(0.05, 1.6) * (0.5 + 0.5 * k));
      K.rings('bicho', { w: [x, q], t0: 0.15, n: 4, gap: 0.22, R1: 80 });
      X.up(3, 'rosa', 0.85, 1.62);
    },
  ),
  twineedle: ofPieces(
    1.5,
    279,
    [
      [0.1, 'typeBug'],
      [0.46, 'sting'],
      [0.74, 'sting'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.3);
      X.R(0.4, { stay: 0.55 });
      for (const [T, k] of [
        [0.46, -12],
        [0.74, 12],
      ]) {
        K.strike('aguja', 'bicho', T - 0.16, T, { r: 28, dist: 90, dy: k, hold: 0.06 });
        K.hit(T, 'bicho', { w: [D.x, D.y + k], star: 38, n: 5, ring: 44 });
      }
    },
  ),
  'u-turn': ofPieces(
    1.7,
    871,
    [
      [0.1, 'typeBug'],
      [0.5, 'impact'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.3);
      const u = inn(span(t, 0.15, 0.5)),
        k = out(span(t, 0.54, 1.05));
      go(s, u * (1 - k), 10);
      if (t > 0.52) s.a.y -= 60 * Math.sin(k * Math.PI);
      K.ln(
        X.arc(
          D.x - z * 20,
          D.y - 30,
          46,
          z > 0 ? 1.4 : 1.74,
          z > 0 ? 1.4 - 4.4 * k : 1.74 + 4.4 * k,
        ),
        8 * K.env(0.52, 1.1, 0.05, 0.2),
        'bicho',
      );
      K.ghosts(0.2, 0.55, 3, 18, 'bicho');
      K.hit(0.5, 'bicho', { star: 50, n: 12, ring: 70, shake: 6 });
      s.a.op = 1 - K.env(1.15, 1.65, 0.1, 0.1);
    },
  ),
  'infestation:n': ofPieces(
    1.1,
    31,
    [
      [0.03, 'typeBug'],
      [0.35, 'damage'],
    ],
    (t, _s, _A, D) => {
      for (let i = 0; i < 24; i++) {
        const q = rnd(i) * TAU + t * 8;
        K.gl(
          'semilla',
          D.x + Math.cos(q) * 48,
          D.y + Math.sin(q) * 44,
          6 * K.env(0.02, 1),
          q,
          i % 3 ? 'oscuro' : 'bicho',
          1,
          Math.sin(q) < 0,
        );
      }
      K.blink(0.35, 0.85, 3);
    },
  ),
} satisfies Record<string, OwnMove>;
