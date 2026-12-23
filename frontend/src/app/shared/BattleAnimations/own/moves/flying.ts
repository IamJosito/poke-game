import { OwnMove } from '../frame';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';

type Point = [x: number, y: number];

/** The light of whoever is getting ready; [k] how much is seen */
const glow = (k: number): void => {
  K.aura('oro', { t0: -1, t1: 99, a: k, size: 12, n: 28, h: 1.3 });
};

export default {
  'aerial-ace': ofPieces(
    1.4,
    310,
    [
      [0.1, 'typeFlying'],
      [0.34, 'cut'],
      [0.48, 'cut'],
    ],
    () => {
      K.dk(0.3);
      K.ghosts(0.1, 0.5, 4, 28, 'viento');
      K.run(0.1, 0.32, 0.85, 1.2, { e: inn, arc: 30 });
      K.fade('A', 0.15, 0.2, 0.4);
      K.cuts('viento', { t0: 0.34, n: 3, gap: 0.07, q: 0.5, dq: 1.3, L: 74, w: 13, c: 5 });
      K.hit(0.42, 'viento', { n: 0, star: 40, ring: 60, sp: 20 });
    },
  ),
  'air-cutter': ofPieces(
    1.6,
    447,
    [
      [0.1, 'typeFlying'],
      [0.52, 'cut'],
      [0.72, 'cut'],
      [0.92, 'cut'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.25);
      K.lean(0.05, 0.3, 0.3);
      for (let i = 0; i < 5; i++) {
        const u = (t - 0.18 - i * 0.1) / 0.36;
        if (u > 0 && u < 1)
          K.gl(
            'luna',
            mix(A.mx, D.x, u),
            mix(A.my, D.y + (rnd(i) - 0.5) * 50, u) - Math.sin(u * Math.PI) * (i % 2 ? 40 : -20),
            19,
            z > 0 ? 2.6 : 0.5,
            'viento',
            1,
            0,
            1,
          );
        K.hit(0.54 + i * 0.1, 'viento', { n: 0, star: 0, ring: 34, sp: 8, push: 4, shake: 2 });
        K.cuts('viento', { t0: 0.52 + i * 0.1, q: 0.4 + i * 0.5, L: 36, w: 8, c: 3, len: 0.2 });
      }
    },
  ),
  'air-slash': ofPieces(
    1.7,
    553,
    [
      [0.05, 'typeFlying'],
      [0.68, 'cut'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.4);
      K.gather('viento', 0.05, 0.35, { w: 'M', R: 70 });
      const u = span(t, 0.38, 0.68);
      if (u > 0 && t < 0.72)
        for (let k = 0; k < 3; k++) {
          const v = Math.max(0, u - k * 0.08),
            P: Point[] = [];
          for (let i = 0; i <= 12; i++) {
            const q = (i / 12 - 0.5) * 2.6;
            P.push([
              mix(A.mx, D.x, v) + z * (Math.cos(q) * 40 - 30),
              mix(A.my, D.y, v) + Math.sin(q) * 62,
            ]);
          }
          K.ln(P, 10 - k * 3, 'viento', 1 - k * 0.3);
        }
      K.hit(0.68, 'viento', { n: 0, R: 100, star: 40, ring: 90, sp: 30, shake: 6 });
      K.cuts('viento', { t0: 0.68, q: 1.4, L: 90, w: 16, c: 4 });
    },
  ),
  'brave-bird': ofPieces(
    2.3,
    721,
    [
      [0.1, 'typeFlying'],
      [1, 'explosion'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.6);
      s.a.y -= 110 * out(span(t, 0.1, 0.55)) * (1 - inn(span(t, 0.75, 1)));
      const b = soft(span(t, 1.2, 1.65)),
        v = inn(span(t, 0.75, 1));
      s.a.x = z * mix(0, Math.abs(D.x - A.x) - 30, v) * (1 - b);
      s.a.y += (D.foot - A.foot) * v * (1 - b);
      const [x, y] = K.pos('A');
      if (t < 1.02) {
        K.aura('aural', { t0: 0.2, t1: 1.02, size: 17, n: 36, h: 1.4 });
        for (const k of [-1, 1])
          K.gl(
            'ala',
            x - z * 10,
            y - 6 + k * 34,
            44 * span(t, 0.3, 0.6),
            k > 0 ? z * 2.4 : -z * 0.3,
            'aural',
            0.9,
            1,
            z,
          );
      }
      K.hit(1, 'aural', {
        len: 0.55,
        R: 150,
        n: 42,
        size: 18,
        star: 84,
        ring: 140,
        flash: 0.6,
        shake: 11,
        push: 20,
      });
      K.shots('pluma', 'aural', {
        w: 'D',
        n: 12,
        t0: 1.02,
        gap: 0.01,
        fl: 0.8,
        spr: 220,
        arc: 70,
        r: 10,
        spin: 4,
        pop: 0,
      });
      if (t > 1.75) K.sway(1.75, 2.15, 3, 60);
      K.sparks(1.75, A.x, A.y, { n: 14, R: 60, c: 'aural' });
    },
  ),
  'drill-peck': ofPieces(
    1.7,
    858,
    [
      [0.1, 'typeFlying'],
      [0.44, 'volley'],
      [0.64, 'volley'],
      [0.84, 'volley'],
      [0.94, 'blow'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.3);
      K.run(0.12, 0.42, 1.15, 1.5, { gap: 70, e: inn });
      const e = K.env(0.36, 1.05, 0.08, 0.12);
      if (e) {
        K.gl('taladro', D.x - z * 34, D.y, 30 * e, 0, 'oro', 1, 0, z);
        for (let i = 0; i < 16; i++) {
          const q = (i / 16) * TAU * 2 + t * 30;
          K.F(
            D.x - z * (70 - i * 4.4),
            D.y + Math.sin(q) * (26 - i * 1.5),
            5 * e,
            0.2,
            'viento',
            Math.cos(q) < 0,
          );
        }
      }
      for (let i = 0; i < 6; i++)
        K.hit(0.44 + i * 0.1, 'oro', { n: 0, star: 22, ring: 0, sp: 8, push: 4, len: 0.18 });
    },
  ),
  'feather-dance': ofPieces(2, 1088, [[0.1, 'typeFlying']], () => {
    K.dk(0.05);
    K.sway(0.1, 0.9, 10, 9);
    K.orbit('pluma', 'viento', { n: 8, R: 70, r: 11, spd: 4, rise: 1, t1: 1 });
    K.rain('pluma', 'viento', {
      n: 26,
      t0: 0.4,
      t1: 1.3,
      r: 10,
      W: 170,
      fl: 0.9,
      slant: 0,
      spin: 2.4,
      pop: 0,
    });
    K.tint('D', 'viento', 0.35, 0.9, 1.8);
    K.icon('flecha', 'aural', 1.25, 1.95, { q: Math.PI, r: 16, dy: -10 });
  }),
  gust: ofPieces(
    1.7,
    946,
    [
      [0.1, 'typeFlying'],
      [0.6, 'impact'],
    ],
    () => {
      K.dk(0.15);
      K.winds('viento', { n: 5, t0: 0.1, t1: 0.7, w: 2.6 });
      K.tornado('viento', { t0: 0.35, t1: 1.6, R1: 58, r: 7, turns: 3.4 });
    },
  ),
  hurricane: ofPieces(
    2.5,
    1238,
    [
      [0.1, 'typeFlying'],
      [2, 'explosion'],
    ],
    (t, s) => {
      K.dk(0.6);
      K.wash('viento', 0.14, 0.2, 2.3);
      K.winds('viento', { n: 14, t0: 0.1, t1: 2.2, w: 5, amp: 26, len: 0.5 });
      K.tornado('viento', {
        t0: 0.4,
        t1: 2.35,
        R0: 34,
        R1: 120,
        h: 1.5,
        n: 84,
        r: 6.5,
        turns: 3,
        spd: 17,
      });
      K.tornado('aural', {
        t0: 0.5,
        t1: 2.3,
        R0: 24,
        R1: 90,
        h: 1.4,
        n: 50,
        r: 7,
        k: 'hoja',
        spd: 14,
      });
      s.d.y -= 36 * K.env(0.7, 2, 0.4, 0.3);
      s.d.rot = Math.sin(t * 11) * 0.4 * K.env(0.7, 2);
      K.quake(0.6, 2.2, 5);
      K.hit(2, 'viento', { R: 130, n: 16, ring: 120, star: 50 });
    },
  ),
  peck: ofPieces(
    1.2,
    1220,
    [
      [0.1, 'typeFlying'],
      [0.38, 'sting'],
    ],
    () => {
      K.dk(0.1);
      K.run(0.08, 0.3, 0.75, 1.05, { arc: 20 });
      K.lean(0.28, 0.46, 0.5);
      K.strike('cuerno', 'oro', 0.28, 0.38, { r: 20, dist: 50, hold: 0.08, tail: 0 });
      K.hit(0.38, 'luz', { n: 0, star: 32, ring: 0, sp: 8, push: 6 });
    },
  ),
  pluck: ofPieces(
    1.6,
    1388,
    [
      [0.1, 'typeFlying'],
      [0.4, 'sting'],
      [0.54, 'sting'],
      [0.68, 'sting'],
      [0.82, 'sting'],
    ],
    () => {
      K.dk(0.15);
      K.run(0.08, 0.32, 1.1, 1.45, { arc: 30 });
      [0.4, 0.54, 0.68, 0.82].forEach((T, i) => {
        K.lean(T - 0.06, T + 0.05, 0.4);
        K.strike('cuerno', 'oro', T - 0.06, T, {
          r: 17,
          dist: 40,
          hold: 0.04,
          tail: 0,
          dy: [-20, 14, -6, 20][i],
        });
        K.hit(T, 'luz', { n: 0, star: 24, ring: 0, sp: 6, push: 4, shake: 2 });
      });
      K.drain('rojo', { k: 'bayas', n: 1, t0: 0.9, t1: 0.95, r: 11, arc: 70 });
      K.shots('pluma', 'viento', {
        w: 'D',
        n: 5,
        t0: 0.6,
        gap: 0.08,
        fl: 0.7,
        spr: 120,
        arc: 30,
        r: 7,
        spin: 3,
        pop: 0,
      });
    },
  ),
  roost: ofPieces(
    2,
    1525,
    [
      [0.1, 'typeFlying'],
      [1.1, 'healing'],
    ],
    (t, _s, A) => {
      K.dk(0.1);
      for (const k of [-1, 1])
        K.gl(
          'ala',
          A.x + k * 50 * K.env(0.1, 0.9),
          A.y - 6,
          32 * K.env(0.1, 1),
          k * (0.2 + 0.2 * Math.sin(t * 9)),
          'luz',
          1,
          1,
          k,
        );
      K.size('A', 0.93, 0.7, 1.7);
      K.rain('pluma', 'luz', {
        w: 'A',
        n: 16,
        t0: 0.3,
        t1: 1.2,
        r: 9,
        fl: 0.85,
        slant: 0,
        spin: 2,
        pop: 0,
        h: 100,
      });
      K.rings('cura', { w: [A.x, A.foot - 6], t0: 0.9, n: 2, sq: 0.28 });
      K.heal(1.1, 1.95);
    },
  ),
  'sky-attack': ofPieces(
    2.6,
    1817,
    [
      [0.05, 'typeFlying'],
      [1.4, 'explosion'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.7);
      K.gather('oro', 0.05, 0.8, { R: 130, n: 32, r: 4 });
      K.aura('oro', { t0: 0.1, t1: 1.4, size: 16, n: 40, h: 1.5 });
      const up = out(span(t, 0.55, 0.95)),
        v = inn(span(t, 1.15, 1.4)),
        b = soft(span(t, 1.65, 2.1));
      s.a.y = -150 * up * (1 - v) * (1 - b) + (D.foot - A.foot) * v * (1 - b);
      s.a.x = z * (Math.abs(D.x - A.x) - 30) * v * (1 - b);
      if (v > 0 && t < 1.5)
        for (let i = 0; i < 24; i++) {
          const [x, y] = K.pos('A');
          K.F(x - z * i * 9, y - i * 8, 24 - i, i / 26, 'oro');
        }
      K.flash(1.4, 0.7);
      K.hit(1.4, 'oro', {
        len: 0.6,
        R: 170,
        n: 50,
        size: 20,
        star: 96,
        ring: 160,
        shake: 12,
        push: 22,
      });
      K.shots('pluma', 'oro', {
        w: 'D',
        n: 14,
        t0: 1.42,
        gap: 0.01,
        fl: 0.9,
        spr: 280,
        arc: 90,
        r: 12,
        spin: 4,
        pop: 0,
      });
    },
  ),
  tailwind: ofPieces(1.9, 1892, [[0.05, 'typeFlying']], (_t, s, A, _D, z) => {
    K.dk(0.02);
    K.winds('viento', {
      n: 16,
      t0: 0.05,
      t1: 1.7,
      w: 4,
      amp: 7,
      len: 0.4,
      y0: (110 * s.h) / 238,
      y1: (230 * s.h) / 238,
    });
    K.winds('aural', {
      n: 6,
      t0: 0.2,
      t1: 1.6,
      w: 2.4,
      amp: 10,
      len: 0.4,
      y0: (100 * s.h) / 238,
      y1: (230 * s.h) / 238,
    });
    K.jet('viento', {
      k: 'hoja',
      w: [A.x - z * 150, A.y - 20],
      to: [A.x + z * 150, A.y - 40],
      t0: 0.2,
      t1: 1.3,
      r0: 7,
      r1: 7,
      n: 12,
      spr: 90,
    });
    K.lean(0.3, 1.5, 0.1);
    K.icon('flecha', 'aural', 0.9, 1.8, { w: 'A', q: z * 1.57, r: 17, dy: -78 });
  }),
  'wing-attack': ofPieces(
    1.5,
    2122,
    [
      [0.1, 'typeFlying'],
      [0.46, 'cut'],
    ],
    (t, _s, _A, _D, z) => {
      K.dk(0.2);
      K.run(0.1, 0.38, 0.95, 1.3, { arc: 40 });
      const [x, y] = K.pos('A'),
        e = K.env(0.12, 0.9, 0.12, 0.15),
        q = Math.sin(span(t, 0.3, 0.55) * Math.PI) * 1.1;
      for (const k of [-1, 1])
        K.gl(
          'ala',
          x + z * 26,
          y + k * 26 - 4,
          40 * e,
          (k > 0 ? 1 : 0) * z * 2 - q * k * z,
          'luz',
          1,
          k < 0,
          z,
        );
      K.cuts('viento', { t0: 0.42, n: 2, gap: 0.06, q: 0.3, dq: 0.7, L: 66, w: 14 });
      K.hit(0.46, 'viento', { star: 44, R: 70, n: 8, ring: 50 });
      K.shots('pluma', 'luz', {
        w: 'D',
        n: 5,
        t0: 0.5,
        gap: 0.02,
        fl: 0.6,
        spr: 130,
        arc: 30,
        r: 8,
        spin: 3,
        pop: 0,
      });
    },
  ),
  'sky-attack:1': ofPieces(
    1.5,
    2016,
    [
      [0.05, 'charge'],
      [0.35, 'typeFlying'],
    ],
    (t, _s, A) => {
      K.dk(0.5 * (1 - span(t, 1.1, 1.5)) + 0.0001, 9);
      K.gather('oro', 0.05, 1.1, { R: 130, n: 32, r: 4 });
      glow(span(t, 0.2, 0.9));
      for (const k of [-1, 1])
        K.gl('ala', A.x + k * 58, A.y - 14, 34 * K.env(0.3, 1.35), k * 0.3, 'oro', 0.85, 1, k);
      K.flash(0.95, 0.25);
    },
  ),
  'sky-attack:wait': ofPieces(2, 2308, [], (t) => {
    glow(1);
  }),
  'sky-attack:2': ofPieces(
    2.2,
    2290,
    [
      [0.08, 'typeFlying'],
      [0.68, 'moveFailed'],
      [0.92, 'explosion'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.65);
      glow(1 - span(t, 0.85, 0.95));
      const u = out(span(t, 0.08, 0.5)),
        v = inn(span(t, 0.68, 0.92)),
        b = soft(span(t, 1.2, 1.7));
      s.a.y = -150 * u * (1 - v) * (1 - b) + (D.foot - A.foot) * v * (1 - b);
      s.a.x = z * (Math.abs(D.x - A.x) - 30) * v * (1 - b);
      if (v > 0 && t < 1.02)
        for (let i = 0; i < 24; i++) {
          const [x, y] = K.pos('A');
          K.F(x - z * i * 9, y - i * 8, 24 - i, i / 26, 'oro');
        }
      K.hit(0.92, 'oro', {
        len: 0.6,
        R: 170,
        n: 50,
        size: 20,
        star: 96,
        ring: 160,
        shake: 12,
        push: 22,
        flash: 0.7,
      });
      K.shots('pluma', 'oro', {
        w: 'D',
        n: 14,
        t0: 0.94,
        gap: 0.01,
        fl: 0.9,
        spr: 280,
        arc: 90,
        r: 12,
        spin: 4,
        pop: 0,
      });
    },
  ),
} as Record<string, OwnMove>;
