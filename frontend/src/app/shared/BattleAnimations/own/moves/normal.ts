import { Draw, OwnMove } from '../frame';
import { bang, dim, go, hurt, sparks } from '../kit';
import { cl, inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { fall, rise } from './arrows';
import { trapFree } from './trap-free';

type Point = [x: number, y: number];

/** Spit Up with what [n] Stockpiles have kept */
const spat =
  (n: number): Draw =>
  () => {
    K.dk(0.2 + n * 0.1);
    K.size('A', 1.06 + n * 0.05, 0.05, 0.4);
    K.ball(n === 3 ? 'oro' : 'luz', 0.4, 0.7, { r: 12 + n * 7, tail: 3 + n * 2, k: 'bola' });
    K.hit(0.7, n === 3 ? 'oro' : 'luz', {
      R: 50 + n * 32,
      n: 6 + n * 10,
      star: 26 + n * 18,
      ring: 40 + n * 28,
      shake: 2 + n * 3,
      flash: n === 3 ? 0.4 : 0,
      push: 6 + n * 5,
    });
  };

/** Echoed Voice the [n]th turn in a row, each one louder */
const echoed =
  (n: number): Draw =>
  () => {
    const C = ['luz', 'aural', 'rosa', 'oro', 'rojo'] as const;
    K.dk(0.12 + n * 0.08);
    for (let i = 0; i < n; i++)
      K.waves(C[i], {
        t0: 0.1 + i * 0.06,
        n: 3,
        gap: 0.1,
        len: 0.5,
        r0: 6 + i * 3,
        r1: 22 + i * 13,
        sq: 1.2,
      });
    K.shots('nota', C[n - 1], {
      n,
      t0: 0.15,
      gap: 0.08,
      fl: 0.45,
      r: 8 + n,
      spr: 50,
      face: 0,
      pop: 0.5,
    });
    K.hit(0.62, C[n - 1], {
      n: 0,
      star: 0,
      ring: 40 + n * 16,
      sp: 6 + n * 4,
      push: 4 + n * 2,
      shake: n,
    });
    K.quake(0.5, 1, n);
  };

const MOVES: Record<string, OwnMove> = {
  bind: ofPieces(
    1.8,
    124,
    [
      [0.1, 'moveFailed'],
      [0.7, 'blow'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.25);
      const u = out(span(t, 0.15, 0.55)),
        e = 1 - span(t, 1.5, 1.75),
        k = 0.8 + 0.2 * Math.abs(Math.sin(t * 8));
      for (let i = 0; i < 4; i++) {
        const y = D.foot - 16 - i * 21,
          w = 52 * k;
        if (e > 0) {
          K.ln(
            Array.from({ length: 13 }, (_, n) => {
              const q = (n / 12) * Math.PI * u;
              return [D.x - Math.cos(q) * w, y + Math.sin(q) * 11];
            }),
            6 * e,
            'lodo',
          );
          K.ln(
            Array.from({ length: 13 }, (_, n) => {
              const q = (n / 12) * Math.PI * u;
              return [D.x - Math.cos(q) * w, y - Math.sin(q) * 9];
            }),
            5 * e,
            'lodo',
            1,
            1,
          );
        }
      }
      K.size('D', 0.9, 0.5, 1.6);
      K.blink(0.55, 1.5, 3);
    },
  ),
  'body-slam': ofPieces(
    1.8,
    416,
    [
      [0.1, 'typeNormal'],
      [0.7, 'explosion'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.35);
      const u = span(t, 0.14, 0.7),
        b = soft(span(t, 1.15, 1.55));
      go(s, soft(u) * (1 - b), 0, 14);
      s.a.y -= 105 * Math.sin(Math.PI * u);
      s.a.rot = z * 1.1 * Math.sin(Math.PI * span(t, 0.3, 1.1));
      K.hit(0.7, 'luz', { R: 100, n: 12, star: 70, ring: 90, shake: 10, flash: 0.3 });
      K.clouds('arena', { w: [D.x, D.foot - 6], t0: 0.7, t1: 1.5, n: 8, W: 170, H: 10, r: 13 });
      s.d.y += 14 * K.env(0.7, 1.1, 0.03, 0.2);
    },
  ),
  covet: ofPieces(
    1.7,
    429,
    [
      [0.1, 'typeNormal'],
      [0.64, 'punch'],
    ],
    () => {
      K.dk(0.15);
      for (const k of [-1, 1])
        K.icon('corazon', 'hada', 0.05, 0.6, { w: 'A', r: 10, dx: k * 20, dy: -76, mode: 'beat' });
      K.run(0.3, 0.56, 1, 1.35, { arc: 10 });
      K.strike('palma', 'hada', 0.5, 0.64, { r: 20, dist: 50, hold: 0.1 });
      K.hit(0.64, 'luz', { n: 0, star: 36, ring: 40, sp: 10 });
      K.drain('rojo', { k: 'bayas', n: 1, t0: 0.7, t1: 0.75, r: 12, arc: 60 });
    },
  ),
  'crush-claw': ofPieces(
    1.7,
    721,
    [
      [0.1, 'typeNormal'],
      [0.5, 'cut'],
    ],
    () => {
      K.dk(0.45);
      K.run(0.12, 0.4, 1.05, 1.4, { arc: 50 });
      K.cuts('rojo', {
        t0: 0.5,
        n: 3,
        gap: 0.02,
        q: 1.25,
        L: 88,
        w: 22,
        sep: 30,
        c: 10,
        len: 0.46,
      });
      K.hit(0.6, 'rojo', { R: 90, star: 56, n: 12, ring: 70, shake: 9, flash: 0.35 });
      K.cracks('lodo', 0.62, 1.4);
      fall(1, 'rojo', 1, 1.6);
    },
  ),
  cut: ofPieces(
    1.3,
    641,
    [
      [0.1, 'typeNormal'],
      [0.38, 'cut'],
    ],
    () => {
      K.dk(0.2);
      K.run(0.1, 0.34, 0.85, 1.15);
      K.cuts('luz', { t0: 0.38, q: 0.75, L: 66, w: 12, c: 6 });
      K.hit(0.44, 'luz', { n: 0, star: 0, ring: 40, sp: 14 });
    },
  ),
  'double-edge': ofPieces(
    2.3,
    1026,
    [
      [0.05, 'typeNormal'],
      [0.92, 'heavyBlow'],
      [1.65, 'blow'],
    ],
    () => {
      K.dk(0.6);
      K.gather('luz', 0.05, 0.5, { R: 100 });
      K.aura('oro', { t0: 0.2, t1: 0.95, size: 15, n: 32 });
      K.run(0.66, 0.92, 1.1, 1.55, { e: inn, back: 20, gap: 32 });
      K.winds('luz', { n: 6, t0: 0.62, t1: 1.1, w: 2.6, amp: 0, len: 0.24 });
      K.hit(0.92, 'oro', {
        len: 0.5,
        R: 140,
        n: 34,
        size: 15,
        star: 90,
        ring: 130,
        shake: 11,
        flash: 0.6,
        push: 22,
      });
      K.hit(1.65, 'rojo', { w: 'A', n: 0, star: 30, ring: 40, sp: 14, shake: 3 });
      K.sway(1.65, 2.1, 3, 60);
    },
  ),
  'double-hit': ofPieces(
    1.6,
    1132,
    [
      [0.1, 'typeNormal'],
      [0.46, 'volley'],
      [0.72, 'punch'],
    ],
    () => {
      K.dk(0.25);
      K.run(0.1, 0.34, 1, 1.35);
      [
        [0.46, -18, -0.5],
        [0.72, 18, 0.5],
      ].forEach(([T, dy, q]) => {
        K.strike('cola', 'luz', T - 0.14, T, { r: 22, dist: 70, dy, face: q });
        K.hit(T, 'luz', {
          w: [K.pos('D')[0], K.pos('D')[1] + dy],
          n: 0,
          star: 44,
          ring: 46,
          sp: 12,
        });
      });
      K.blink(0.46, 1.1, 8);
    },
  ),
  'echoed-voice': ofPieces(
    1.8,
    1331,
    [
      [0.1, 'typeNormal'],
      [0.65, 'volley'],
      [0.93, 'volley'],
      [1.21, 'volley'],
    ],
    () => {
      K.dk(0.3);
      for (let i = 0; i < 3; i++)
        K.waves((['aural', 'rosa', 'oro'] as const)[i], {
          t0: 0.1 + i * 0.28,
          n: 3,
          gap: 0.07,
          len: 0.55,
          r0: 6 + i * 4,
          r1: 30 + i * 20,
          sq: 1.2,
        });
      K.shots('nota', 'aural', {
        n: 3,
        t0: 0.15,
        gap: 0.28,
        fl: 0.5,
        r: 10,
        spr: 50,
        face: 0,
        pop: 0.7,
      });
      K.blink(0.6, 1.5, 6);
    },
  ),
  endeavor: ofPieces(
    1.8,
    1344,
    [
      [0.05, 'typeNormal'],
      [0.76, 'heavyBlow'],
    ],
    () => {
      K.dk(0.4);
      K.sway(0.05, 0.5, 3, 50);
      K.rain('gota', 'agua', { w: 'A', n: 7, t0: 0.05, t1: 0.4, r: 5, h: 0, W: 70, slant: 0 });
      K.tint('A', 'rojo', 0.4, 0.1, 0.8);
      K.run(0.5, 0.74, 1.15, 1.5, { gap: 44 });
      K.hit(0.76, 'rojo', { R: 90, star: 60, ring: 80, n: 16, shake: 8 });
      for (const w of ['A', 'D'] as const) {
        const [x, y] = K.pos(w),
          e = K.env(1, 1.7);
        K.gl('carta', x, y - 72, 11 * e, 1.57, w === 'A' ? 'cura' : 'rojo');
      }
    },
  ),
  explosion: ofPieces(
    2.6,
    1512,
    [
      [0.1, 'typeNormal'],
      [1, 'explosion'],
    ],
    (t, s, A) => {
      K.dk(0.6);
      K.tint('A', 'luz', 0.95, 0.1, 0.85, 4);
      K.size('A', 1.35, 0.1, 0.92);
      s.a.x += Math.sin(t * 90) * 4 * K.env(0.2, 0.85);
      K.rings('oro', { t0: 0.15, n: 3, R0: 120, R1: 10, gap: 0.18, len: 0.4 });
      K.flash(0.85, 1);
      K.quake(0.85, 2, 14);
      for (let i = 0; i < 70; i++) {
        const a = (t - 0.85 - rnd(i) * 0.3) / (0.7 + 0.6 * rnd(i + 3));
        if (a > 0 && a < 1) {
          const q = rnd(i + 5) * TAU,
            R = 330 * out(a) * (0.2 + 0.8 * rnd(i + 7));
          K.F(
            A.x + Math.cos(q) * R,
            A.y + Math.sin(q) * R * 0.7 - 30 * a,
            34 * (1 - a) ** 0.7,
            a,
            i % 4 ? 'n' : 'w',
            i % 3 === 0 ? 1 : 0,
          );
        }
      }
      for (const k of [0, 0.1])
        if (t > 0.86 + k)
          s.front.ring.push([
            A.x,
            A.y,
            420 * out(span(t, 0.86 + k, 1.5 + k)),
            0.8,
            1 - span(t, 0.86 + k, 1.5 + k),
            'f',
          ]);
      K.clouds('oscuro', {
        w: 'C',
        t0: 1.3,
        t1: 2.55,
        n: 20,
        W: (460 * s.w) / 512,
        H: (150 * s.h) / 238,
        r: 28,
        from: 'A',
      });
      s.a.op = t > 0.9 ? 0.25 + 0.75 * span(t, 2.2, 2.55) : 1;
      K.blink(1, 1.9, 24);
      K.hit(1, 'oro', { R: 140, n: 20, star: 80 });
    },
  ),
  'extreme-speed': ofPieces(
    1.4,
    1773,
    [
      [0.05, 'typeNormal'],
      [0.58, 'heavyBlow'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.3);
      K.fade('A', 0, 0.14, 0.3);
      K.ghosts(0.06, 0.3, 5, 34, 'aural');
      K.run(0.1, 0.3, 0.85, 1.15, { e: inn, arc: 0, gap: 40 });
      for (let i = 0; i < 5; i++) {
        const T = 0.3 + i * 0.055,
          u = span(t, T, T + 0.09),
          q = i * 2.4;
        if (u > 0 && u < 1)
          K.ln(
            [
              [D.x + Math.cos(q) * 110 * (1 - 2 * u), D.y + Math.sin(q) * 70 * (1 - 2 * u)],
              [
                D.x + Math.cos(q) * 110 * (1 - 2 * Math.max(0, u - 0.4)),
                D.y + Math.sin(q) * 70 * (1 - 2 * Math.max(0, u - 0.4)),
              ],
            ],
            9,
            'aural',
          );
      }
      K.hit(0.58, 'aural', { R: 90, n: 10, star: 60, ring: 90, sp: 26, shake: 7, flash: 0.3 });
      K.winds('aural', { n: 8, t0: 0.05, t1: 0.6, w: 2.4, amp: 0, len: 0.2 });
    },
  ),
  'fake-out': ofPieces(
    1.3,
    1755,
    [
      [0.1, 'typeNormal'],
      [0.32, 'punch'],
    ],
    () => {
      K.dk(0.2);
      K.run(0.05, 0.2, 0.8, 1.1, { gap: 56, e: inn, arc: 0 });
      for (const k of [-1, 1])
        K.strike('palma', 'oro', 0.2, 0.32, {
          r: 22,
          q: k > 0 ? 1.57 : -1.57,
          dist: 60,
          tail: 0,
          hold: 0.2,
          face: k > 0 ? 0 : 3.14,
        });
      K.hit(0.32, 'oro', { n: 0, star: 64, ring: 70, sp: 18, push: 14, flash: 0.25 });
      K.icon('aviso', 'oro', 0.4, 0.95, { r: 15, dy: -60, mode: 'shake' });
    },
  ),
  'false-swipe': ofPieces(
    1.5,
    1985,
    [
      [0.1, 'typeNormal'],
      [0.4, 'cut'],
      [0.52, 'cut'],
    ],
    () => {
      K.dk(0.25);
      K.run(0.1, 0.34, 0.95, 1.3, { arc: 20 });
      K.cuts('luz', { t0: 0.4, q: 0.5, L: 80, w: 14, c: 24, len: 0.5 });
      K.strike('palma', 'luz', 0.36, 0.5, { r: 20, q: -0.6, dist: 80, face: 1.8 });
      K.hit(0.52, 'luz', { n: 0, star: 20, ring: 30, sp: 6, push: 4, shake: 1 });
      K.icon('corazon', 'cura', 0.8, 1.4, { r: 11, dy: -58, mode: 'beat' });
    },
  ),
  feint: ofPieces(
    1.4,
    1936,
    [
      [0.1, 'typeNormal'],
      [0.6, 'punch'],
    ],
    (_t, s, _A, _D, z) => {
      K.dk(0.25);
      s.ghost.push({
        x: z * 130 * K.env(0.08, 0.5),
        y: -30 * K.env(0.08, 0.5),
        op: 0.6 * K.env(0.08, 0.5),
        tint: ['#eef8fd', 0.5],
      });
      K.run(0.36, 0.54, 0.95, 1.25, { e: inn, arc: -24 });
      K.strike('puno', 'luz', 0.48, 0.6, {
        r: 22,
        q: z > 0 ? 2.4 : 0.74,
        dist: 70,
        face: -z * 0.5,
      });
      K.hit(0.6, 'luz', { n: 0, star: 46, ring: 50, sp: 12 });
    },
  ),
  flail: ofPieces(
    1.8,
    2073,
    [
      [0.1, 'typeNormal'],
      [0.42, 'volley'],
      [0.6, 'volley'],
      [0.78, 'volley'],
      [0.96, 'volley'],
      [1.14, 'blow'],
    ],
    (t, s, _A, D) => {
      K.dk(0.3);
      K.run(0.08, 0.32, 1.35, 1.65, { gap: 46 });
      const e = K.env(0.3, 1.3, 0.08, 0.1);
      s.a.rot += Math.sin(t * 24) * 0.7 * e;
      s.a.y -= Math.abs(Math.sin(t * 17)) * 22 * e;
      K.rain('gota', 'agua', { w: 'A', n: 9, t0: 0.3, t1: 1.1, r: 4, h: 0, slant: 0 });
      [0.42, 0.6, 0.78, 0.96, 1.14].forEach((T, i) =>
        K.hit(T, i % 2 ? 'oro' : 'luz', {
          w: [D.x + (rnd(i) - 0.5) * 60, D.y + (rnd(i + 4) - 0.5) * 56],
          n: 0,
          star: 26 + i * 6,
          ring: 0,
          sp: 8,
        }),
      );
      K.blink(0.42, 1.35, 7);
    },
  ),
  'fury-attack': ofPieces(
    1.7,
    2396,
    [
      [0.1, 'typeNormal'],
      [0.38, 'sting'],
      [0.54, 'sting'],
      [0.7, 'sting'],
      [0.86, 'sting'],
      [1.02, 'sting'],
    ],
    () => {
      K.dk(0.25);
      K.run(0.08, 0.28, 1.25, 1.55, { gap: 74 });
      [0.38, 0.54, 0.7, 0.86, 1.02].forEach((T, i) => {
        K.strike('cuerno', 'luz', T - 0.1, T, {
          r: 21,
          dist: 56,
          hold: 0.03,
          tail: 0,
          dy: [-22, 10, -6, 24, 0][i],
        });
        K.hit(T, 'luz', {
          w: [K.pos('D')[0], K.pos('D')[1] + [-22, 10, -6, 24, 0][i]],
          n: 0,
          star: 24,
          ring: 22,
          sp: 5,
          shake: 2,
        });
      });
      K.blink(0.38, 1.2, 5);
    },
  ),
  'fury-swipes': ofPieces(
    1.7,
    2533,
    [
      [0.1, 'typeNormal'],
      [0.36, 'cut'],
      [0.52, 'cut'],
      [0.68, 'cut'],
      [0.84, 'cut'],
      [1, 'cut'],
    ],
    () => {
      K.dk(0.25);
      K.run(0.08, 0.28, 1.25, 1.55, { gap: 60 });
      [0.36, 0.52, 0.68, 0.84, 1].forEach((T, i) => {
        K.cuts('oro', {
          t0: T,
          n: 3,
          gap: 0.01,
          q: i % 2 ? 2.3 : 0.85,
          L: 38,
          w: 8,
          sep: 13,
          c: 5,
          len: 0.22,
        });
        K.hit(T + 0.05, 'oro', { n: 0, star: 0, ring: 30, sp: 6, push: 4, shake: 2 });
      });
    },
  ),
  'giga-impact': ofPieces(
    2.6,
    2670,
    [
      [0.05, 'typeNormal'],
      [1.18, 'quake'],
      [1.24, 'blow'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.75);
      K.gather('veneno', 0.05, 0.85, { R: 140, n: 34, r: 4 });
      K.aura('veneno', { t0: 0.1, t1: 1.2, size: 19, n: 46, h: 1.6 });
      K.quake(0.4, 0.9, 4);
      K.run(0.95, 1.18, 1.5, 1.95, { e: inn, back: 0, gap: 26, arc: 0 });
      const [x, y] = K.pos('A');
      if (t > 0.95 && t < 1.22) {
        for (let i = 0; i < 3; i++)
          s.front.ring.push([x + z * (30 - i * 34), y, 46 + i * 15, 1.1, 0.9 - i * 0.25, 'oro']);
        for (let i = 0; i < 22; i++)
          K.F(
            x - z * i * 11,
            y + (rnd(i) - 0.5) * 50,
            22 - i * 0.8,
            i / 24,
            i % 2 ? 'veneno' : 'oro',
          );
      }
      K.hit(1.18, 'veneno', {
        len: 0.65,
        R: 180,
        n: 54,
        size: 21,
        star: 104,
        ring: 190,
        shake: 14,
        flash: 0.85,
        push: 28,
        c: 'oro',
      });
      K.hit(1.24, 'oro', { R: 120, n: 26, size: 14, star: 60, ring: 120, push: 0 });
      K.cracks('roca', 1.2, 2.4, { L: 180, n: 10 });
      if (t > 2) s.a.y += 4 * Math.sin(t * 9);
    },
  ),
  guillotine: ofPieces(
    2.4,
    2776,
    [
      [0.1, 'typeNormal'],
      [1.28, 'cut'],
    ],
    (t, s, _A, D) => {
      K.dk(0.85, 2.3);
      const e = span(t, 0.15, 0.5),
        c = inn(span(t, 1.12, 1.28)),
        off = span(t, 1.55, 1.8);
      if (off < 1)
        for (const k of [-1, 1]) {
          const x = D.x + k * mix(130, 6, c),
            q = k * mix(0.5, 0.1, c);
          K.gl('luna', x, D.y - 6, 58 * e, k > 0 ? q : Math.PI + q, 'metal', 1 - off);
        }
      K.gl('brillo', D.x + 100, D.y - 60, 22 * K.env(0.7, 1.05), t * 3, 'luz');
      K.ln(
        [
          [D.x, -10],
          [D.x, s.h + 2],
        ],
        3,
        'rojo',
        K.env(0.55, 1.2) * 0.6,
        1,
      );
      K.flash(1.28, 0.9);
      K.hit(1.28, 'rojo', {
        len: 0.55,
        R: 140,
        n: 24,
        star: 0,
        ring: 150,
        sp: 40,
        shake: 12,
        push: 0,
      });
      K.cuts('luz', { t0: 1.27, q: 1.57, L: 130, w: 20, c: 0, len: 0.5 });
      K.tint('D', 'oscuro', 0.5, 1.28, 2.2, 0);
    },
  ),
  headbutt: ofPieces(
    1.5,
    2851,
    [
      [0.1, 'typeNormal'],
      [0.48, 'blow'],
    ],
    () => {
      K.dk(0.25);
      K.run(0.16, 0.48, 0.95, 1.3, { e: inn, back: 16, gap: 48, arc: 6 });
      K.lean(0.36, 0.62, 0.6);
      K.hit(0.48, 'luz', { R: 70, n: 6, star: 60, ring: 60, sp: 14, push: 15 });
      K.orbit('estrella', 'oro', { w: 'D', n: 3, R: 40, dy: -46, r: 8, t0: 0.7, t1: 1.4 });
    },
  ),
  'horn-attack': ofPieces(
    1.5,
    3081,
    [
      [0.1, 'typeNormal'],
      [0.48, 'sting'],
    ],
    () => {
      K.dk(0.25);
      K.run(0.16, 0.46, 0.95, 1.3, { e: inn, back: 14, gap: 70 });
      K.strike('cuerno', 'luz', 0.32, 0.48, { r: 34, dist: 90, hold: 0.18 });
      K.hit(0.48, 'luz', { R: 80, n: 6, star: 48, ring: 0, sp: 18, open: 1.5, push: 14 });
    },
  ),
  'horn-drill': ofPieces(
    2.5,
    3187,
    [
      [0.05, 'typeNormal'],
      [1.1, 'heavyBlow'],
      [1.28, 'heavyBlow'],
      [1.46, 'heavyBlow'],
      [1.64, 'heavyBlow'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.85, 2.4);
      K.gather('metal', 0.05, 0.7, { R: 120, n: 28 });
      K.run(0.85, 1.1, 1.8, 2.2, { e: inn, gap: 92, arc: 0 });
      const e = K.env(0.3, 1.75, 0.3, 0.15),
        [x, y] = K.pos('A');
      K.gl(
        'taladro',
        x + z * 66,
        mix(y - 10, D.y, span(t, 0.85, 1.1)),
        52 * e,
        Math.sin(t * 80) * 0.04,
        'metal',
        1,
        0,
        z,
      );
      for (let i = 0; i < 20; i++) {
        const q = (i / 20) * TAU * 2 + t * 26;
        K.F(
          x + z * (20 + i * 5),
          mix(y - 10, D.y, span(t, 0.85, 1.1)) + Math.sin(q) * (42 - i * 1.9),
          7 * e,
          0.2,
          'viento',
          Math.cos(q) < 0,
        );
      }
      for (let i = 0; i < 6; i++)
        K.hit(1.1 + i * 0.09, 'metal', {
          n: 0,
          star: 30,
          ring: 0,
          sp: 14,
          push: 6,
          shake: 7,
          len: 0.18,
        });
      K.flash(1.64, 0.8);
      K.hit(1.64, 'metal', { len: 0.5, R: 150, n: 20, star: 90, ring: 150, sp: 40, shake: 12 });
      K.tint('D', 'oscuro', 0.5, 1.64, 2.35, 0);
    },
  ),
  'hyper-beam': ofPieces(
    2.6,
    3324,
    [
      [0.07, 'charge'],
      [0.92, 'typeNormal'],
      [1.05, 'explosion'],
      [1.9, 'explosion'],
    ],
    (t, s, A, _D, z) => {
      K.dk(0.75);
      K.gather('oro', 0.05, 0.85, { w: 'M', R: 120, n: 36, r: 4 });
      const e = K.env(0.2, 0.95, 0.4, 0.05);
      K.gl('bola', A.mx, A.my, 20 * e, 0, 'oro');
      K.flash(0.92, 0.8);
      K.beam('rojo', 0.92, 2, { w: 31, over: 160, amp: 4 });
      K.beam('oro', 0.94, 1.96, { w: 22, over: 160, amp: 2 });
      K.quake(0.92, 2, 9);
      K.hit(1.05, 'oro', { R: 160, n: 34, star: 0, ring: 140 });
      K.hit(1.9, 'oro', {
        len: 0.5,
        R: 160,
        n: 36,
        size: 17,
        star: 80,
        ring: 150,
        shake: 10,
        push: 22,
      });
      s.a.x -= z * 12 * K.env(0.92, 2.1, 0.05, 0.3);
      if (t > 2.05) K.clouds('oscuro', { w: 'A', t0: 2.05, t1: 2.58, n: 5, W: 70, H: 30, r: 9 });
    },
  ),
  'hyper-voice': ofPieces(
    1.9,
    3492,
    [
      [0.1, 'typeDragon'],
      [0.62, 'explosion'],
    ],
    (t, s, A, _D, z) => {
      K.dk(0.4);
      K.size('A', 1.14, 0.08, 1.2);
      for (let i = 0; i < 8; i++) {
        const a = (t - 0.25 - i * 0.1) / 0.5;
        if (a > 0 && a < 1)
          K.ln(
            Array.from({ length: 15 }, (_, k) => {
              const q = (k / 14 - 0.5) * 2.2;
              return [
                A.mx + z * Math.cos(q) * 330 * a,
                A.my - 40 * a * (z > 0 ? 1 : -1.4) + Math.sin(q) * 190 * a,
              ];
            }),
            8 * (1 - a * 0.6),
            i % 2 ? 'oro' : 'luz',
            1 - a * 0.5,
          );
      }
      K.quake(0.3, 1.3, 6);
      s.wobble = 2.4 * K.env(0.3, 1.3);
      K.hit(0.62, 'luz', { n: 0, star: 0, ring: 90, sp: 20 });
      K.blink(0.62, 1.5, 14);
    },
  ),
  'last-resort': ofPieces(
    2.4,
    3629,
    [
      [0.1, 'typeNormal'],
      [1.1, 'heavyBlow'],
    ],
    (t, _s, A) => {
      K.dk(0.7);
      for (let i = 0; i < 5; i++) {
        const g = span(t, 0.08 + i * 0.08, 0.22 + i * 0.08),
          c = inn(span(t, 0.7, 0.9)),
          q = -Math.PI / 2 + (i / 5) * TAU + t;
        K.gl(
          'estrella',
          A.x + Math.cos(q) * 78 * (1 - c),
          A.y - 8 + Math.sin(q) * 66 * (1 - c),
          15 * g * (1 - c * 0.5),
          t * 4,
          'oro',
        );
      }
      K.aura('oro', { t0: 0.85, t1: 1.12, size: 18, n: 36 });
      K.run(0.92, 1.1, 1.5, 1.9, { e: inn, gap: 40 });
      K.hit(1.1, 'oro', {
        len: 0.6,
        R: 160,
        n: 44,
        size: 18,
        star: 96,
        ring: 160,
        shake: 12,
        flash: 0.6,
        push: 24,
      });
      K.shots('estrella', 'oro', {
        w: 'D',
        n: 14,
        t0: 1.12,
        gap: 0.01,
        fl: 0.7,
        spr: 280,
        arc: 80,
        r: 11,
        spin: 7,
        pop: 0,
      });
    },
  ),
  'mega-kick': ofPieces(
    2,
    3704,
    [
      [0.05, 'typeNormal'],
      [0.82, 'heavyBlow'],
    ],
    () => {
      K.dk(0.5);
      K.gather('oro', 0.05, 0.45, { R: 100 });
      K.run(0.4, 0.66, 1.3, 1.65, { arc: 50, gap: 66 });
      K.strike('pie', 'oro', 0.6, 0.82, { r: 48, dist: 130, hold: 0.24, face: -0.6 });
      K.hit(0.82, 'oro', {
        len: 0.5,
        R: 140,
        n: 30,
        size: 15,
        star: 86,
        ring: 130,
        shake: 11,
        flash: 0.55,
        push: 26,
      });
    },
  ),
  'mega-punch': ofPieces(
    1.9,
    3872,
    [
      [0.08, 'typeNormal'],
      [0.78, 'heavyBlow'],
    ],
    () => {
      K.dk(0.45);
      K.rings('luz', { t0: 0.08, n: 2, R0: 90, R1: 14 });
      K.lean(0.05, 0.5, -0.4);
      K.run(0.42, 0.64, 1.2, 1.55, { gap: 78 });
      K.strike('puno', 'oro', 0.58, 0.78, { r: 42, dist: 120, hold: 0.22 });
      K.hit(0.78, 'oro', {
        len: 0.45,
        R: 120,
        n: 22,
        star: 76,
        ring: 110,
        shake: 9,
        flash: 0.45,
        push: 20,
      });
    },
  ),
  'pay-day': ofPieces(
    1.7,
    3916,
    [
      [0.1, 'typeNormal'],
      [0.48, 'volley'],
      [0.6, 'volley'],
      [0.72, 'volley'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.15);
      K.shots('bola', 'oro', {
        n: 7,
        t0: 0.12,
        gap: 0.06,
        fl: 0.36,
        r: 10,
        arc: 56,
        spr: 56,
        pop: 0.8,
      });
      K.rain('bola', 'oro', { n: 18, t0: 0.6, t1: 1.1, r: 8, W: 150, fl: 0.4, slant: 0, pop: 0.7 });
      for (let i = 0; i < 7; i++)
        K.gl(
          'brillo',
          D.x + (rnd(i) - 0.5) * 130,
          D.foot - rnd(i + 4) * 60,
          8 * K.env(0.7 + i * 0.08, 1 + i * 0.08, 0.08, 0.12),
          0,
          'luz',
        );
    },
  ),
  pound: ofPieces(
    1.2,
    3991,
    [
      [0.1, 'typeNormal'],
      [0.4, 'punch'],
    ],
    () => {
      K.dk(0.1);
      K.run(0.08, 0.32, 0.75, 1.05);
      K.strike('palma', 'luz', 0.28, 0.4, { r: 24, q: -1.57, dist: 60, face: 3.14, tail: 0 });
      K.hit(0.4, 'luz', { n: 0, star: 42, ring: 0, sp: 12, push: 7 });
    },
  ),
  'quick-attack': ofPieces(
    1.2,
    4345,
    [
      [0.05, 'typeNormal'],
      [0.28, 'blow'],
    ],
    (_t, s) => {
      K.dk(0.15);
      K.ghosts(0.06, 0.36, 3, 28, 'luz');
      K.run(0.08, 0.28, 0.75, 1.05, { e: inn, arc: 0, gap: 46 });
      K.winds('luz', {
        n: 5,
        t0: 0.05,
        t1: 0.5,
        w: 2,
        amp: 0,
        len: 0.2,
        y0: (80 * s.h) / 238,
        y1: (200 * s.h) / 238,
      });
      K.hit(0.28, 'luz', { n: 0, star: 46, ring: 46, sp: 14, push: 12 });
    },
  ),
  'raging-bull': ofPieces(
    2,
    4451,
    [
      [0.1, 'typeNormal'],
      [0.86, 'sting'],
    ],
    (_t, _s, A, _D, z) => {
      K.dk(0.45);
      [0.06, 0.26].forEach((T) => {
        K.lean(T, T + 0.18, -0.25);
        K.burst(T + 0.08, A.x - z * 30, A.foot - 4, {
          n: 7,
          R: 50,
          size: 8,
          ang: -1.57,
          open: 2.4,
          p: 'arena',
          life: 0.35,
        });
      });
      K.aura('rojo', { t0: 0.15, t1: 0.85, size: 15, n: 32 });
      K.run(0.52, 0.84, 1.35, 1.7, { e: inn, gap: 54, arc: 0, back: 16 });
      K.clouds('arena', {
        w: [A.x + (K.pos('D')[0] - A.x) * 0.3, A.foot - 14],
        t0: 0.56,
        t1: 1.3,
        n: 9,
        W: 150,
        H: 16,
        r: 14,
      });
      K.strike('cuerno', 'rojo', 0.68, 0.86, { r: 34, dist: 80, dy: -16, hold: 0.2 });
      K.strike('cuerno', 'rojo', 0.68, 0.86, { r: 34, dist: 80, dy: 18, hold: 0.2 });
      K.hit(0.86, 'rojo', { R: 130, n: 28, star: 74, ring: 110, shake: 10, flash: 0.45, push: 24 });
    },
  ),
  'rapid-spin': ofPieces(
    1.6,
    4557,
    [
      [0.1, 'typeNormal'],
      [0.5, 'blow'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.2);
      K.run(0.12, 0.5, 0.95, 1.35, { arc: 0, gap: 40 });
      s.a.rot = z * TAU * 5 * span(t, 0.05, 1);
      const [x, y, h] = K.pos('A'),
        e = K.env(0.08, 1.05);
      for (let k = 0; k < 3; k++) {
        const P = Array.from({ length: 17 }, (_, i): Point => [
          x + Math.cos((i / 16) * TAU * 0.8 + t * 26 + k * 2) * h * 0.62,
          y + (k - 1) * 28 + Math.sin((i / 16) * TAU * 0.8 + t * 26 + k * 2) * 10,
        ]);
        K.ln(P, 3.4 * e, 'viento');
      }
      K.hit(0.5, 'viento', { n: 0, star: 40, ring: 60, sp: 24 });
      rise(1, 'aural', 1, 1.55);
    },
  ),
  retaliate: ofPieces(
    1.9,
    4663,
    [
      [0.1, 'typeNormal'],
      [0.78, 'cut'],
    ],
    () => {
      K.dk(0.55);
      K.icon('estrella', 'aural', 0.06, 0.7, { w: 'A', r: 12, dy: -88, mode: 'float' });
      K.gather('aural', 0.15, 0.6, { R: 90 });
      K.aura('rojo', { t0: 0.35, t1: 0.85, n: 28, size: 14 });
      K.run(0.6, 0.8, 1.25, 1.6, { e: inn });
      K.cuts('rojo', { t0: 0.78, n: 2, gap: 0.04, q: 0.7, dq: 1.6, L: 80, w: 18 });
      K.hit(0.86, 'rojo', { R: 110, n: 20, star: 62, ring: 90, shake: 8, flash: 0.35, push: 16 });
    },
  ),
  round: ofPieces(
    1.8,
    4676,
    [
      [0.1, 'typeNormal'],
      [0.85, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.25);
      const u = soft(span(t, 0.15, 0.85));
      for (let i = 0; i < 8; i++) {
        const q = (i / 8) * TAU + t * 6,
          R = 34 + 8 * Math.sin(t * 9);
        if (t < 0.9)
          K.gl(
            'nota',
            mix(A.mx, D.x, u) + Math.cos(q) * R * span(t, 0.05, 0.3),
            mix(A.my, D.y, u) + Math.sin(q) * R * span(t, 0.05, 0.3),
            11,
            0,
            (['aural', 'rosa', 'oro', 'cura'] as const)[i % 4],
          );
      }
      K.hit(0.85, 'aural', { R: 90, n: 0, star: 44, ring: 90, sp: 22, push: 8 });
      K.shots('nota', 'oro', {
        w: 'D',
        n: 8,
        t0: 0.86,
        gap: 0.01,
        fl: 0.6,
        spr: 180,
        arc: 40,
        r: 9,
        face: 0,
        pop: 0,
      });
    },
  ),
  scratch: ofPieces(
    1.2,
    4875,
    [
      [0.1, 'typeNormal'],
      [0.33, 'cut'],
    ],
    () => {
      K.dk(0.12);
      K.run(0.08, 0.3, 0.75, 1.05);
      K.cuts('luz', { t0: 0.33, n: 3, gap: 0.03, q: 0.95, L: 44, w: 9, sep: 16, c: 8 });
      K.hit(0.4, 'luz', { n: 0, star: 0, ring: 0, sp: 12, push: 7, shake: 2 });
    },
  ),
  'self-destruct': ofPieces(
    2.4,
    5198,
    [
      [0.1, 'typeNormal'],
      [0.98, 'impact'],
    ],
    (t, s, A) => {
      K.dk(0.55);
      for (let i = 0; i < 4; i++)
        K.tint('A', i % 2 ? 'rojo' : 'luz', 0.9, 0.1 + i * 0.16, 0.28 + i * 0.16, 3);
      K.size('A', 1.2, 0.1, 0.8);
      K.icon('reloj', 'rojo', 0.08, 0.75, { w: 'A', r: 13, dy: -88, mode: 'shake' });
      K.flash(0.8, 0.9);
      K.quake(0.8, 1.7, 11);
      K.burst(0.8, A.x, A.y, { n: 60, R: 230, size: 28, life: 0.9, p: 'n', lift: 50 });
      K.burst(0.82, A.x, A.y, { n: 24, R: 120, size: 20, life: 0.6, p: 'w', seed: 90 });
      if (t > 0.8)
        s.front.ring.push([
          A.x,
          A.y,
          330 * out(span(t, 0.8, 1.35)),
          0.85,
          1 - span(t, 0.8, 1.35),
          'f',
        ]);
      K.clouds('oscuro', { w: 'A', t0: 1.05, t1: 2.35, n: 14, W: 200, H: 130, r: 24 });
      s.a.op = t > 0.85 ? 0.25 + 0.75 * span(t, 2, 2.35) : 1;
      K.hit(0.98, 'oro', { R: 120, n: 24, star: 70, ring: 100, push: 20 });
    },
  ),
  slam: ofPieces(
    1.6,
    5056,
    [
      [0.1, 'typeNormal'],
      [0.56, 'heavyBlow'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.3);
      K.run(0.1, 0.38, 1, 1.35, { gap: 70 });
      const w = inn(span(t, 0.34, 0.56)),
        e = K.env(0.28, 0.85, 0.08, 0.15);
      if (e)
        K.ln(
          Array.from({ length: 11 }, (_, i) => {
            const q = mix(-2.4, 0.25, w) - (10 - i) * 0.05 * (1 - w);
            return [D.x - z * 50 + z * Math.cos(q) * i * 11, D.y + 30 + Math.sin(q) * i * 11];
          }),
          14 * e,
          'lucha',
        );
      K.hit(0.56, 'luz', { R: 90, n: 8, star: 62, ring: 60, shake: 7, push: 8 });
      K.clouds('arena', { w: [D.x, D.foot - 6], t0: 0.57, t1: 1.3, n: 6, W: 130, H: 8, r: 11 });
    },
  ),
  snore: ofPieces(
    1.9,
    5224,
    [
      [0.1, 'doze'],
      [0.75, 'impact'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.45);
      s.a.rot = -z * 0.22 * K.env(0.05, 1.75);
      s.a.s *= 1 + 0.05 * Math.sin(t * 9);
      for (let i = 0; i < 5; i++) {
        const u = (t - 0.15 - i * 0.2) / 0.6;
        if (u > 0 && u < 1)
          K.gl(
            'zeta',
            mix(A.mx, D.x, u),
            mix(A.my - 20, D.y, u) + Math.sin(u * 9) * 10,
            9 + 20 * u,
            Math.sin(t * 5 + i) * 0.3,
            'aural',
          );
        if (u >= 1 && u < 1.4) s.front.star.push([D.x, D.y, 26, (1.4 - u) / 0.4, 'aural']);
      }
      K.quake(0.6, 1.6, 3);
      K.blink(0.75, 1.7, 7);
    },
  ),
  'spit-up': ofPieces(
    1.8,
    5423,
    [
      [0.1, 'typeNormal'],
      [0.68, 'impact'],
      [0.88, 'explosion'],
    ],
    () => {
      K.dk(0.4);
      K.size('A', 1.18, 0.05, 0.45);
      for (let i = 0; i < 3; i++) {
        K.ball(i === 2 ? 'oro' : 'luz', 0.4 + i * 0.1, 0.68 + i * 0.1, {
          r: 16 + i * 5,
          arc: 20 - i * 10,
          tail: 5,
          k: 'bola',
        });
        K.hit(0.68 + i * 0.1, i === 2 ? 'oro' : 'luz', {
          R: 80 + i * 24,
          n: 8 + i * 8,
          star: 36 + i * 18,
          ring: 50 + i * 24,
          shake: 4 + i * 3,
        });
      }
    },
  ),
  stomp: ofPieces(
    1.6,
    5498,
    [
      [0.1, 'typeNormal'],
      [0.58, 'punch'],
    ],
    (_t, s, _A, D) => {
      K.dk(0.25);
      K.run(0.12, 0.4, 1, 1.35, { arc: 60 });
      K.strike('pie', 'lodo', 0.38, 0.58, { r: 32, q: -1.57, dist: 120, face: 0.2, hold: 0.24 });
      s.d.y += 14 * K.env(0.58, 1, 0.03, 0.15);
      s.d.s *= 1 - 0.1 * K.env(0.58, 1, 0.03, 0.15);
      K.hit(0.58, 'luz', { n: 0, star: 50, ring: 0, shake: 8, sp: 14, push: 0 });
      K.rings('arena', { w: [D.x, D.foot - 6], t0: 0.58, n: 1, sq: 0.28, R1: 110 });
    },
  ),
  strength: ofPieces(
    2,
    5728,
    [
      [0.1, 'typeNormal'],
      [0.98, 'quake'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.3);
      K.run(0.08, 0.3, 1.35, 1.7, { gap: 58 });
      K.tint('A', 'rojo', 0.35, 0.2, 1);
      const u = soft(span(t, 0.38, 0.66)),
        v = inn(span(t, 0.82, 0.98));
      s.d.y = -80 * u * (1 - v);
      s.d.rot = Math.sin(t * 30) * 0.06 * u * (1 - v);
      s.d.x += z * 30 * v * (1 - span(t, 1.3, 1.7));
      K.rings('luz', { w: 'A', t0: 0.3, n: 2 });
      K.hit(0.98, 'luz', { R: 110, n: 10, star: 66, ring: 90, shake: 10, sp: 18, push: 0 });
      K.cracks('roca', 0.98, 1.8);
    },
  ),
  'super-fang': ofPieces(
    1.7,
    5927,
    [
      [0.1, 'typeNormal'],
      [0.56, 'heavyBlow'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.45);
      K.run(0.08, 0.34, 1.05, 1.4, { gap: 84 });
      const c = inn(span(t, 0.42, 0.56)),
        e = K.env(0.16, 0.95, 0.1, 0.15);
      for (const k of [-1, 1])
        K.gl('carta', D.x + k * 13, D.y - 62 * (1 - c) - 12, 26 * e, 0, 'luz');
      for (const k of [-1, 1])
        K.gl('carta', D.x + k * 13, D.y + 62 * (1 - c) + 34, 18 * e, 0, 'luz');
      K.hit(0.56, 'luz', { R: 90, n: 0, star: 62, ring: 80, sp: 24, flash: 0.3, shake: 8 });
      K.ln(
        [
          [D.x, D.y - 60],
          [D.x - 8, D.y - 20],
          [D.x + 8, D.y + 10],
          [D.x, D.y + 56],
        ],
        5,
        'rojo',
        K.env(0.6, 1.3),
      );
    },
  ),
  swift: ofPieces(
    1.7,
    5909,
    [
      [0.1, 'typeNormal'],
      [0.54, 'volley'],
      [0.71, 'volley'],
    ],
    () => {
      K.dk(0.35);
      K.shots('estrella', 'oro', {
        n: 14,
        t0: 0.12,
        gap: 0.055,
        fl: 0.42,
        r: 11,
        arc: 60,
        spr: 70,
        spin: 12,
        tail: 4,
        pop: 0.7,
      });
    },
  ),
  tackle: ofPieces(
    1.2,
    6077,
    [
      [0.1, 'typeNormal'],
      [0.38, 'blow'],
    ],
    () => {
      K.dk(0.1);
      K.run(0.12, 0.38, 0.75, 1.05, { e: inn, back: 12, gap: 44, arc: 10 });
      K.hit(0.38, 'luz', { n: 0, star: 44, ring: 0, sp: 14, push: 13 });
    },
  ),
  'take-down': ofPieces(
    1.9,
    6307,
    [
      [0.1, 'typeNormal'],
      [0.6, 'heavyBlow'],
    ],
    () => {
      K.dk(0.35);
      K.run(0.22, 0.6, 0.95, 1.4, { e: inn, back: 24, gap: 34, arc: 0 });
      K.clouds('arena', { w: 'A', t0: 0.15, t1: 0.8, n: 7, r: 12, H: 20 });
      K.hit(0.6, 'luz', { R: 110, n: 14, star: 74, ring: 100, shake: 9, flash: 0.35, push: 22 });
      K.sparks(1.45, K.pos('A')[0], K.pos('A')[1], { n: 12, R: 50, c: 'r' });
      K.sway(1.42, 1.8, 3, 60);
    },
  ),
  thrash: ofPieces(
    2.3,
    6351,
    [
      [0.1, 'typeNormal'],
      [0.5, 'volley'],
      [0.72, 'volley'],
      [0.94, 'heavyBlow'],
      [1.16, 'heavyBlow'],
      [1.38, 'heavyBlow'],
      [1.6, 'heavyBlow'],
    ],
    (t, s, _A, D) => {
      K.dk(0.5);
      K.tint('A', 'rojo', 0.45, 0.05, 1.8);
      K.icon('cruz', 'rojo', 0.05, 0.4, { w: 'A', r: 14, dy: -84 });
      K.run(0.24, 0.44, 1.75, 2.1, { gap: 40 });
      const e = K.env(0.42, 1.7, 0.05, 0.1);
      s.a.x += Math.sin(t * 15) * 34 * e;
      s.a.rot += Math.sin(t * 19) * 0.4 * e;
      [0.5, 0.72, 0.94, 1.16, 1.38, 1.6].forEach((T, i) => {
        K.hit(T, i % 2 ? 'rojo' : 'oro', {
          w: [D.x + (i % 2 ? 24 : -24), D.y + (rnd(i) - 0.5) * 50],
          n: 5,
          star: 36 + i * 7,
          ring: 40 + i * 12,
          sp: 10,
          shake: 5 + i,
        });
      });
      K.blink(0.5, 1.9, 12);
      K.clouds('arena', { w: [D.x, D.foot - 10], t0: 0.5, t1: 2, n: 9, W: 190, H: 14, r: 13 });
    },
  ),
  'tri-attack': ofPieces(
    2.1,
    6612,
    [
      [0.1, 'typeNormal'],
      [0.92, 'impact'],
      [1.04, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.6);
      const C = ['n', 'hielo', 'elec'] as const,
        T0 = [
          [0, -44],
          [-40, 30],
          [40, 30],
        ];
      T0.forEach(([dx, dy], i) => {
        const g = span(t, 0.06 + i * 0.08, 0.3 + i * 0.08),
          u = inn(span(t, 0.55 + i * 0.06, 0.92 + i * 0.06));
        if (u >= 1) return;
        for (let k = 5; k >= 0; k--) {
          const v = Math.max(0, u - k * 0.04);
          K.F(
            mix(A.mx + dx, D.x + dx * 0.5, v),
            mix(A.my + dy, D.y + dy * 0.5, v),
            15 * g * (1 - k * 0.13),
            k * 0.14,
            C[i],
          );
        }
      });
      if (t > 0.35 && t < 0.95) {
        const u = inn(span(t, 0.55, 0.95)),
          f = (i: number): Point => [
            mix(A.mx + T0[i][0], D.x + T0[i][0] * 0.5, u),
            mix(A.my + T0[i][1], D.y + T0[i][1] * 0.5, u),
          ];
        K.ln([f(0), f(1), f(2), f(0)], 3, 'luz');
      }
      [0.92, 0.98, 1.04].forEach((T, i) =>
        K.hit(T, (['oro', 'hielo', 'elec'] as const)[i], {
          n: 8,
          star: 44,
          ring: 70 + i * 16,
          sp: 12,
          R: 100,
        }),
      );
      K.burst(0.93, D.x, D.y, { n: 14, R: 80, p: 'n', size: 13 });
      K.spikes('cristal', 'hielo', { t0: 1, n: 5, h: 24, W: 90, len: 0.6 });
      K.crackle(1.05, 1.8, { n: 4 });
    },
  ),
  uproar: ofPieces(
    2,
    6625,
    [
      [0.1, 'typeDragon'],
      [0.6, 'impact'],
      [1.1, 'impact'],
    ],
    (t, s, A) => {
      K.dk(0.35);
      K.hop(0.05, 0.3, 12);
      K.hop(0.35, 0.6, 12);
      K.hop(0.65, 0.9, 12);
      for (let i = 0; i < 12; i++) {
        const a = (t - 0.1 - i * 0.11) / 0.55;
        if (a > 0 && a < 1) {
          const q = rnd(i) * TAU;
          K.gl(
            (['aviso', 'nota', 'rayo', 'cruz'] as const)[i % 4],
            A.x + Math.cos(q) * 190 * a,
            A.y + Math.sin(q) * 120 * a,
            9 + 12 * a,
            q * 0.3,
            (['rojo', 'oro', 'aural', 'rosa'] as const)[i % 4],
            1 - a * 0.5,
          );
        }
      }
      K.waves('rojo', { t0: 0.2, n: 7, gap: 0.14, len: 0.45, r1: 60 });
      K.quake(0.2, 1.5, 5);
      K.blink(0.6, 1.6, 9);
      s.wobble = 1.5 * K.env(0.2, 1.6);
    },
  ),
  'vice-grip': ofPieces(
    1.6,
    6855,
    [
      [0.1, 'typeNormal'],
      [0.52, 'blow'],
      [0.76, 'blow'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.3);
      K.run(0.08, 0.32, 1, 1.35, { gap: 80 });
      const c = inn(span(t, 0.38, 0.52)) - 0.18 * Math.sin(Math.PI * span(t, 0.6, 0.74)),
        e = K.env(0.18, 0.95, 0.1, 0.12);
      for (const k of [-1, 1])
        K.gl('cuerno', D.x + k * mix(84, 34, c), D.y, 36 * e, k > 0 ? Math.PI : 0, 'metal');
      K.hit(0.52, 'luz', { n: 0, star: 40, ring: 50, sp: 14, push: 3 });
      K.hit(0.76, 'luz', { n: 0, star: 50, ring: 60, sp: 14, push: 3 });
      K.size('D', 0.88, 0.5, 0.95);
    },
  ),
  wrap: ofPieces(
    1.9,
    6837,
    [
      [0.1, 'moveFailed'],
      [0.7, 'blow'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.25);
      const u = soft(span(t, 0.1, 0.7)),
        e = 1 - span(t, 1.55, 1.8),
        P: Point[] = [],
        [x0, y0] = K.pos('A');
      for (let i = 0; i <= 20; i++) {
        const w = (i / 20) * Math.min(1, u * 2);
        P.push([
          mix(x0, D.x - z * 48, w),
          mix(y0, D.foot - 14, w) + Math.sin(w * 6 + t * 5) * 14 * (1 - w),
        ]);
      }
      if (e > 0) {
        K.ln(P, 7 * e, 'rosa', 1, 1);
        if (u > 0.4)
          for (let k = 0; k < 3; k++) {
            const v = cl((u - 0.4) * 5 - k);
            if (v > 0)
              K.ln(
                Array.from({ length: 13 }, (_, n) => {
                  const q = (n / 12) * Math.PI * v;
                  return [
                    D.x - z * Math.cos(q) * 50,
                    D.foot - 14 - k * 25 - n * 1.6 * v + Math.sin(q) * 12,
                  ];
                }),
                8 * e * (0.9 + 0.15 * Math.sin(t * 12)),
                'rosa',
              );
          }
      }
      K.size('D', 0.92, 0.7, 1.7);
      K.blink(0.75, 1.6, 3);
    },
  ),
  slash: {
    duration: 1.7,
    sounds: [
      [0.1, 'typeNormal'],
      [0.55, 'cut'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.3, 0.2, 0.34, 0.8, 1.1);
      go(
        s,
        out(span(t, 0.12, 0.32)) * (1 - cl(span(t, 0.85, 1.2)) ** 2 * (3 - 2 * span(t, 0.85, 1.2))),
        22,
        84,
      );
      s.a.x -= dir * 10 * Math.sin(Math.PI * span(t, 0, 0.14));
      if (t > 0.12 && t < 0.36)
        for (let i = 0; i < 7; i++) {
          const y = A.y - 50 + i * 15;
          s.front.streak.push([
            A.x + dir * 20 + s.a.x * 0.3,
            y - 10,
            A.x + s.a.x,
            y + s.a.y,
            1 - span(t, 0.24, 0.36),
          ]);
        }
      for (let i = 0; i < 3; i++) {
        const a = (t - 0.34 - i * 0.085) / 0.34;
        if (a > 0 && a < 1)
          s.front.slash.push([
            D.x - 26 + i * 24,
            D.y - 2 + i * 3,
            56,
            out(cl(a * 2.4)),
            cl((a - 0.35) / 0.65),
          ]);
      }
      bang(s, 0.52, D.x, D.y, { star: 58, ring: 66, c: 'w', flash: 0.3, light: '255,255,255' });
      sparks(s, 0.5, D.x, D.y, { n: 26, R: 88, c: 'w' });
      hurt(s, 0.36, 0.95, 14);
    },
  },
  'hyper-beam:2': ofPieces(1.4, 2427, [[0.2, 'moveFailed']], (t, s, A, _D, z) => {
    s.a.y += 5 * K.env(0.05, 1.3);
    s.a.s *= 1 - 0.03 * Math.abs(Math.sin(t * 6)) * K.env(0.05, 1.3);
    s.a.rot = -z * 0.06 * K.env(0.05, 1.3);
    K.clouds('oscuro', { w: [A.mx, A.my - 10], t0: 0.1, t1: 1.3, n: 5, W: 50, H: 26, r: 8 });
    for (let i = 0; i < 3; i++) {
      const u = (t - 0.25 - i * 0.3) / 0.5;
      if (u > 0 && u < 1)
        K.gl('gota', A.x - z * (34 + 14 * u), A.y - 44 + 34 * u * u, 6, 0, 'agua', 1 - u * 0.5);
    }
    K.tint('A', 'oscuro', 0.3, 0.05, 1.35);
  }),
  'giga-impact:2': ofPieces(1.4, 2595, [[0.1, 'daze']], (t, s) => {
    s.a.x += Math.sin(t * 5) * 5 * K.env(0.05, 1.3);
    s.a.rot = Math.sin(t * 5) * 0.08 * K.env(0.05, 1.3);
    K.orbit('estrella', 'veneno', { n: 4, R: 40, r: 8, dy: -62, sq: 0.28, t0: 0.08, t1: 1.35 });
    K.crackle(0.1, 1.2, { w: 'A', n: 2, R: 46, p: 'veneno', s: 1.3 });
    K.tint('A', 'veneno', 0.22, 0.05, 1.35);
  }),
  'thrash:n': ofPieces(
    1.6,
    3262,
    [
      [0.1, 'typeNormal'],
      [0.3, 'blow'],
      [0.5, 'blow'],
      [0.7, 'heavyBlow'],
      [0.9, 'heavyBlow'],
    ],
    (t, s, _A, D) => {
      K.dk(0.45);
      K.tint('A', 'rojo', 0.45, 0, 1.3);
      K.run(0.06, 0.22, 1.1, 1.42, { gap: 40, e: inn });
      const e = K.env(0.2, 1.05, 0.05, 0.1);
      s.a.x += Math.sin(t * 17) * 34 * e;
      s.a.rot += Math.sin(t * 21) * 0.4 * e;
      [0.3, 0.5, 0.7, 0.9].forEach((T, i) =>
        K.hit(T, i % 2 ? 'rojo' : 'oro', {
          w: [D.x + (i % 2 ? 24 : -24), D.y + (rnd(i + 3) - 0.5) * 50],
          n: 5,
          star: 38 + i * 8,
          ring: 44 + i * 13,
          sp: 10,
          shake: 5 + i,
        }),
      );
      K.blink(0.3, 1.2, 12);
    },
  ),
  'uproar:n': ofPieces(1.5, 3673, [[0.08, 'typeNormal']], (t, s, A) => {
    K.dk(0.35);
    K.hop(0.05, 0.25, 14);
    K.hop(0.3, 0.5, 14);
    K.hop(0.55, 0.75, 14);
    for (let i = 0; i < 12; i++) {
      const v = (t - 0.05 - i * 0.07) / 0.5;
      if (v > 0 && v < 1) {
        const q = (i / 12) * TAU + 1;
        K.gl(
          (['nota', 'aviso', 'cruz', 'rayo'] as const)[i % 4],
          A.x + Math.cos(q) * 200 * v,
          A.y + Math.sin(q) * 126 * v,
          10 + 13 * v,
          q * 0.3,
          (['oro', 'rojo', 'rosa', 'aural'] as const)[i % 4],
          1 - v * 0.5,
        );
      }
    }
    K.rings('rojo', { t0: 0.08, n: 5, gap: 0.17, R1: 210, len: 0.5 });
    K.quake(0.1, 1.1, 6);
    K.blink(0.4, 1.2, 9);
    s.wobble = 1.6 * K.env(0.1, 1.2);
  }),
  'uproar:end': ofPieces(1, 3872, [[0.1, 'statusHealed']], (_t, _s, A) => {
    K.rings('aural', { t0: 0.1, n: 2, R0: 80, R1: 16 });
    K.clouds('luz', { w: [A.mx, A.my - 14], t0: 0.25, t1: 0.95, n: 3, W: 30, H: 10, r: 7 });
  }),
  'spit-up:1': ofPieces(
    1.5,
    5485,
    [
      [0.1, 'typeNormal'],
      [0.7, 'impact'],
    ],
    spat(1),
  ),
  'spit-up:2': ofPieces(
    1.5,
    5622,
    [
      [0.1, 'typeNormal'],
      [0.7, 'impact'],
    ],
    spat(2),
  ),
  'spit-up:3': ofPieces(
    1.5,
    5759,
    [
      [0.1, 'typeNormal'],
      [0.7, 'explosion'],
    ],
    spat(3),
  ),
  'echoed-voice:1': ofPieces(
    1.4,
    6873,
    [
      [0.1, 'typeNormal'],
      [0.6, 'volley'],
    ],
    echoed(1),
  ),
  'echoed-voice:2': ofPieces(
    1.4,
    7010,
    [
      [0.1, 'typeNormal'],
      [0.6, 'volley'],
    ],
    echoed(2),
  ),
  'echoed-voice:3': ofPieces(
    1.4,
    7147,
    [
      [0.1, 'typeNormal'],
      [0.6, 'volley'],
      [0.76, 'volley'],
    ],
    echoed(3),
  ),
  'echoed-voice:4': ofPieces(
    1.4,
    7284,
    [
      [0.1, 'typeNormal'],
      [0.6, 'volley'],
      [0.76, 'volley'],
    ],
    echoed(4),
  ),
  'echoed-voice:5': ofPieces(
    1.4,
    7421,
    [
      [0.1, 'typeNormal'],
      [0.6, 'volley'],
      [0.76, 'volley'],
      [0.92, 'volley'],
    ],
    echoed(5),
  ),
  'bind:n': ofPieces(
    1,
    7310,
    [
      [0.05, 'locked'],
      [0.35, 'damage'],
    ],
    (t, _s, _A, D) => {
      const e = K.env(0.03, 0.9, 0.1, 0.15),
        w = 52 * (1 - 0.22 * Math.sin(Math.PI * span(t, 0.25, 0.6)));
      for (let i = 0; i < 4; i++)
        for (const k of [-1, 1])
          K.ln(
            Array.from({ length: 13 }, (_, n) => {
              const q = (n / 12) * Math.PI;
              return [D.x - Math.cos(q) * w, D.foot - 16 - i * 21 + k * Math.sin(q) * 10];
            }),
            5.5 * e,
            'lodo',
            1,
            k < 0,
          );
      K.size('D', 0.88, 0.25, 0.7);
      K.blink(0.35, 0.8, 3);
    },
  ),
  'wrap:n': ofPieces(
    1,
    7447,
    [
      [0.05, 'locked'],
      [0.35, 'damage'],
    ],
    (t, _s, _A, D, z) => {
      const e = K.env(0.03, 0.9, 0.1, 0.15),
        w = 50 * (1 - 0.2 * Math.sin(Math.PI * span(t, 0.25, 0.6)));
      for (let k = 0; k < 3; k++)
        K.ln(
          Array.from({ length: 13 }, (_, n) => {
            const q = (n / 12) * Math.PI;
            return [D.x - z * Math.cos(q) * w, D.foot - 14 - k * 25 - n * 1.6 + Math.sin(q) * 12];
          }),
          8 * e,
          'rosa',
        );
      K.size('D', 0.9, 0.25, 0.7);
      K.blink(0.35, 0.8, 3);
    },
  ),
  'bind:free': trapFree,
  'wrap:free': trapFree,
};

export default MOVES;
