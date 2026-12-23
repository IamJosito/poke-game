import { OwnMove } from '../frame';
import { go } from '../kit';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';

type Point = [x: number, y: number];

export default {
  'bullet-punch': ofPieces(
    1.4,
    372,
    [
      [0.1, 'typeSteel'],
      [0.3, 'volley'],
      [0.46, 'volley'],
      [0.62, 'volley'],
      [0.78, 'punch'],
    ],
    () => {
      K.dk(0.3);
      K.run(0.06, 0.22, 0.95, 1.25, { e: inn, arc: 0, gap: 76 });
      for (let i = 0; i < 7; i++) {
        const T = 0.3 + i * 0.08;
        K.strike('puno', 'metal', T - 0.07, T, {
          r: 16,
          dist: 70,
          hold: 0.02,
          dy: [-24, 16, -6, 26, -16, 8, 0][i],
          tail: 1,
        });
        K.hit(T, 'metal', {
          w: [K.pos('D')[0], K.pos('D')[1] + [-24, 16, -6, 26, -16, 8, 0][i]],
          n: 0,
          star: 24,
          ring: 0,
          sp: 7,
          shake: 3,
          len: 0.16,
        });
      }
      K.blink(0.3, 1, 5);
    },
  ),
  'flash-cannon': ofPieces(
    2,
    509,
    [
      [0, 'charge'],
      [0.62, 'typeSteel'],
      [0.76, 'impact'],
    ],
    () => {
      K.dk(0.65);
      K.gather('luz', 0.05, 0.6, { w: 'M', R: 90, n: 28 });
      K.rings('metal', { w: 'M', t0: 0.15, n: 3, R0: 60, R1: 8, gap: 0.13, len: 0.3 });
      K.flash(0.62, 0.5);
      K.beam('metal', 0.62, 1.4, { w: 19, over: 100, amp: 1 });
      K.waves('luz', { t0: 0.66, n: 5, gap: 0.11, len: 0.3, r0: 16, r1: 30, sq: 1.3 });
      K.hit(0.76, 'metal', { R: 120, n: 10, sp: 36, star: 0, ring: 100, shake: 7 });
    },
  ),
  'gyro-ball': ofPieces(
    1.9,
    553,
    [
      [0.1, 'typeSteel'],
      [0.78, 'heavyBlow'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.4);
      K.run(0.45, 0.78, 1.2, 1.6, { e: inn, arc: 0, gap: 36 });
      s.a.rot = z * TAU * 4 * inn(span(t, 0.05, 0.8));
      const [x, y, h] = K.pos('A'),
        e = K.env(0.1, 0.95, 0.3, 0.12);
      for (let k = 0; k < 3; k++)
        K.ln(
          Array.from({ length: 21 }, (_, i) => [
            x + Math.cos((i / 20) * TAU) * h * (0.62 + k * 0.06),
            y + (k - 1) * 22 + Math.sin((i / 20) * TAU + t * 20) * 9,
          ]),
          4 * e,
          'metal',
          0.85,
          k % 2,
        );
      K.hit(0.78, 'metal', { R: 110, n: 8, sp: 36, star: 62, ring: 90, shake: 8 });
    },
  ),
  'heavy-slam': ofPieces(
    2,
    721,
    [
      [0.1, 'typeSteel'],
      [0.88, 'quake'],
    ],
    (t, s, _A, D) => {
      K.dk(0.4);
      const u = out(span(t, 0.12, 0.55)),
        v = inn(span(t, 0.7, 0.88)),
        b = soft(span(t, 1.3, 1.7));
      go(s, (u * 0.85 + v * 0.15) * (1 - b), 0, 4);
      s.a.y -= 130 * u * (1 - v);
      s.a.s *= 1 + 0.16 * u * (1 - b);
      K.tint('A', 'metal', 0.6, 0.1, 1.2);
      s.back.scorch.push([D.x, D.foot - 4, 60 * u * (1 - v), 0.8]);
      s.d.y += 16 * K.env(0.86, 1.3, 0.03, 0.2);
      K.hit(0.88, 'metal', {
        w: [D.x, D.foot - 20],
        R: 140,
        n: 14,
        sp: 30,
        star: 74,
        ring: 0,
        shake: 13,
        flash: 0.4,
      });
      K.rings('metal', { w: 'D', t0: 0.89, n: 3, gap: 0.08, sq: 0.28, dy: 46, R1: 150 });
      K.cracks('roca', 0.88, 1.8, { L: 140, n: 8 });
    },
  ),
  'iron-defense': ofPieces(1.7, 920, [[0.1, 'typeSteel']], (t, _s, A) => {
    K.dk(0.4);
    K.tint('A', 'metal', 0.85, 0.2, 1.45, 3);
    const w = span(t, 0.55, 0.95);
    if (w > 0 && w < 1)
      K.ln(
        [
          [A.x - 70 + 140 * w, A.foot - 6],
          [A.x - 40 + 140 * w, A.y - 70],
        ],
        9,
        'luz',
        0.8,
      );
    [0, 1, 2, 3].forEach((i) =>
      K.icon('carta', 'metal', 0.1 + i * 0.07, 1.4, {
        w: 'A',
        r: 17,
        dx: [-52, 52, -52, 52][i],
        dy: [-26, -26, 30, 30][i],
      }),
    );
    K.hit(0.45, 'metal', { w: 'A', n: 0, star: 0, ring: 90, shake: 3, sp: 18 });
  }),
  'iron-head': ofPieces(
    1.6,
    964,
    [
      [0.1, 'typeSteel'],
      [0.52, 'punch'],
    ],
    () => {
      K.dk(0.4);
      K.tint('A', 'metal', 0.7, 0.05, 0.9);
      K.run(0.18, 0.5, 1, 1.35, { e: inn, back: 16, gap: 50, arc: 0 });
      K.lean(0.35, 0.7, 0.5);
      K.strike('cabeza', 'metal', 0.34, 0.52, { r: 30, dist: 80 });
      K.hit(0.52, 'metal', {
        R: 100,
        n: 8,
        sp: 34,
        star: 66,
        ring: 80,
        flash: 0.35,
        shake: 8,
        push: 16,
      });
    },
  ),
  'iron-tail': ofPieces(
    1.8,
    1101,
    [
      [0.1, 'typeSteel'],
      [0.68, 'quake'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.45);
      K.run(0.12, 0.42, 1.15, 1.5, { arc: 44 });
      K.spin(0.44, 0.8, 1);
      const w = inn(span(t, 0.46, 0.68)),
        e = K.env(0.42, 1, 0.05, 0.15);
      if (e) {
        const q = mix(-2.6, 0.1, w);
        const P = Array.from({ length: 11 }, (_, i): Point => [
          D.x - z * 60 + z * Math.cos(q) * 12 * i,
          D.y + 34 + Math.sin(q) * 12 * i,
        ]);
        K.ln(P, 17 * e, 'metal');
        K.gl('gema', ...P[10], 18 * e, q * z + 1.57, 'metal');
      }
      K.hit(0.68, 'metal', { R: 110, n: 6, sp: 36, star: 68, ring: 90, shake: 9, flash: 0.4 });
      K.cracks('roca', 0.7, 1.5);
    },
  ),
  'metal-claw': ofPieces(
    1.5,
    1269,
    [
      [0.1, 'typeSteel'],
      [0.4, 'cut'],
    ],
    () => {
      K.dk(0.35);
      K.run(0.1, 0.36, 0.95, 1.3);
      K.cuts('metal', { t0: 0.4, n: 3, gap: 0.05, q: 0.9, L: 60, w: 14, sep: 22, c: 16 });
      K.hit(0.48, 'metal', { n: 0, star: 0, ring: 50, sp: 26, R: 80 });
    },
  ),
  'metal-sound': ofPieces(1.8, 1437, [[0.1, 'typeSteel']], (t, s, A, D, z) => {
    K.dk(0.35);
    K.sway(0.1, 0.8, 2.5, 60);
    for (let i = 0; i < 6; i++) {
      const a = (t - 0.12 - i * 0.13) / 0.5;
      if (a > 0 && a < 1)
        K.ln(
          Array.from({ length: 13 }, (_, k) => {
            const q = (k / 12 - 0.5) * 2;
            return [
              mix(A.mx, D.x, a) + z * Math.cos(q) * 30 * (0.5 + a) + (k % 2) * 7,
              mix(A.my, D.y, a) + Math.sin(q) * 60 * (0.4 + a),
            ];
          }),
          3.4,
          'metal',
          1 - a * 0.4,
        );
    }
    K.sway(0.6, 1.4, 4, 70, 'D');
    K.icon('flecha', 'metal', 1.1, 1.7, { q: Math.PI, r: 15, dy: -56 });
    s.wobble = 1.4 * K.env(0.4, 1.2);
  }),
  'meteor-mash': ofPieces(
    2.1,
    1574,
    [
      [0.1, 'typeSteel'],
      [0.88, 'heavyBlow'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.7);
      for (let i = 0; i < 26; i++)
        K.gl(
          'brillo',
          rnd(i) * s.w,
          (rnd(i + 9) * 130 * s.h) / 238,
          4 * K.env(0.1, 1.9),
          0,
          'luz',
          0.8,
          1,
        );
      K.hop(0.1, 0.5, 30);
      K.run(0.4, 0.62, 1.4, 1.75, { gap: 78 });
      K.strike('puno', 'metal', 0.6, 0.88, {
        r: 36,
        q: z > 0 ? -2.5 : -0.64,
        dist: 230,
        face: 0.6 * z,
        hold: 0.22,
      });
      if (t > 0.6 && t < 0.92)
        for (let i = 0; i < 12; i++) {
          const u = Math.max(0, inn(span(t, 0.6, 0.88)) - i * 0.05),
            q = z > 0 ? -2.5 : -0.64;
          K.gl(
            'estrella',
            D.x + Math.cos(q) * 230 * (1 - u),
            D.y + Math.sin(q) * 230 * (1 - u),
            11 - i * 0.7,
            i + t * 6,
            i % 2 ? 'oro' : 'aural',
            1 - i * 0.07,
          );
        }
      K.hit(0.88, 'oro', {
        len: 0.5,
        R: 140,
        n: 26,
        size: 14,
        star: 78,
        ring: 120,
        sp: 34,
        shake: 11,
        flash: 0.5,
        push: 18,
      });
      K.shots('estrella', 'oro', {
        w: 'D',
        n: 10,
        t0: 0.9,
        gap: 0.01,
        fl: 0.6,
        spr: 230,
        arc: 60,
        r: 9,
        spin: 7,
        pop: 0,
      });
    },
  ),
  'smart-strike': ofPieces(
    1.7,
    1742,
    [
      [0.1, 'typeSteel'],
      [0.74, 'sting'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.4);
      const e = K.env(0.1, 0.8, 0.15, 0.1),
        c = 1 - soft(span(t, 0.1, 0.55));
      K.gl(
        'diana',
        D.x + Math.cos(t * 7) * 50 * c,
        D.y + Math.sin(t * 9) * 36 * c,
        (24 + 14 * c) * e,
        0,
        'rojo',
      );
      K.run(0.5, 0.72, 1.15, 1.5, { e: inn, gap: 70 });
      K.strike('cuerno', 'metal', 0.56, 0.74, { r: 34, dist: 120, hold: 0.2, face: 0 });
      K.hit(0.74, 'metal', { R: 90, n: 4, sp: 30, star: 60, ring: 60, shake: 6 });
    },
  ),
} as Record<string, OwnMove>;
