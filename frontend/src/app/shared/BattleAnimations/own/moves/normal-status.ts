import { Draw, OwnMove } from '../frame';
import { bang, dim, light, sparks } from '../kit';
import { cl, inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { fall, rise } from './arrows';

type Point = [x: number, y: number];

/** Stockpile for the [n]th time */
const stockpiled =
  (n: number): Draw =>
  (t, _s, A) => {
    K.dk(0.15 + n * 0.06);
    const u = inn(span(t, 0.1, 0.42));
    if (u < 1 && t > 0.08) K.gl('bola', A.x, mix(-10, A.y, u), 16, 0, 'oro');
    K.hit(0.42, 'oro', { w: 'A', n: 0, star: 0, ring: 44 + n * 18, sp: 6 + n * 5, shake: n });
    K.size('A', 1 + n * 0.06, 0.42, 1.25);
    for (let i = 0; i < n; i++) {
      const q = (i / n) * TAU + t * 4,
        e = K.env(0.42, 1.28);
      K.gl(
        'bola',
        A.x + Math.cos(q) * 66,
        A.y + Math.sin(q) * 22,
        9 * e,
        0,
        'oro',
        1,
        Math.sin(q) < 0,
      );
    }
  };

/** Swallow with what [n] Stockpiles have kept */
const swallowed =
  (n: number): Draw =>
  (t, s) => {
    K.dk(0.15);
    K.orbit('bola', 'oro', { n, R: 66, r: 12, sq: 0.8, spd: 6, t0: 0.05, t1: 0.6, close: 1 });
    s.a.s *= 1 + 0.05 * n * Math.sin(Math.PI * span(t, 0.55, 0.8));
    K.rings('cura', { t0: 0.68, n, gap: 0.12, R1: 60 + n * 14 });
    K.rise('mas', 'cura', { t0: 0.75, t1: 1.45, n: 3 + n * 4, r: 5 + n, h: 60 + n * 16 });
  };

type Hearers = readonly ('A' | 'D')[];

/** Perish Song with [n] turns left for those in [who]: usually both, as both hear it */
const countdown =
  (n: number, who: Hearers = ['A', 'D']): Draw =>
  (t) => {
    K.dk(0.5);
    for (const w of who) {
      const [x, y] = K.pos(w),
        b = 1 + 0.4 * Math.sin(Math.PI * span(t, 0.2, 0.45));
      K.gl('calavera', x, y - 78, 13 * K.env(0.05, 1.15) * b, 0, 'sombra');
      for (let i = 0; i < 3; i++) {
        const on = i < n,
          just = i === n;
        if (on || just)
          K.gl(
            'bola',
            x + (i - 1) * 20,
            y - 52,
            6 * K.env(0.05, 1.15) * (just ? 1 - span(t, 0.3, 0.5) : 1),
            0,
            'rojo',
          );
        if (just) K.sparks(0.35, x + (i - 1) * 20, y - 52, { n: 7, R: 26, c: 'rojo', life: 0.3 });
      }
    }
    for (const w of who) K.rings('sombra', { w, t0: 0.2, n: 1, R1: 70 });
  };

/** And with none */
const countedOut =
  (who: Hearers = ['A', 'D']): Draw =>
  (t) => {
    K.dk(0.85);
    for (const w of who) {
      const [x, y] = K.pos(w);
      K.gl(
        'calavera',
        x,
        y - 60 + 50 * inn(span(t, 0.2, 0.6)),
        15 + 26 * span(t, 0.2, 0.6),
        0,
        'sombra',
        1 - span(t, 0.75, 1.1),
      );
      K.hit(0.62, 'sombra', { w, n: 20, R: 90, star: 40, ring: 90, shake: 5, sp: 16 });
      K.tint(w, 'sombra', 0.75, 0.55, 1.6, 1);
      K.drain('aural', {
        k: 'nota',
        from: w,
        to: [x, y - 130],
        n: 5,
        t0: 0.75,
        t1: 1,
        r: 9,
        arc: 16,
      });
    }
  };

const MOVES: Record<string, OwnMove> = {
  acupressure: ofPieces(
    1.7,
    341,
    [
      [0.05, 'charge'],
      [0.42, 'impact'],
      [0.64, 'impact'],
    ],
    (t, _s, A) => {
      K.dk(0.3);
      [
        [-26, -30],
        [20, 6],
        [-10, 34],
      ].forEach(([dx, dy], i) => {
        const T = 0.2 + i * 0.22;
        strikeA(T, dx, dy);
        K.hit(T, 'oro', { w: [A.x + dx, A.y + dy], n: 0, star: 22, ring: 34, sp: 8, shake: 1 });
      });
      function strikeA(T: number, dx: number, dy: number) {
        const u = inn(span(t, T - 0.14, T)),
          f = span(t, T + 0.12, T + 0.22);
        if (t > T - 0.14 && f < 1)
          K.gl('mano', A.x + dx + 70 * (1 - u) + 16, A.y + dy, 15, 0, 'luz', 1 - f, 0, -1);
      }
      K.tint('A', 'oro', 0.4, 0.9, 1.6);
      rise(1, 'oro', 0.95, 1.62);
    },
  ),
  'after-you': ofPieces(1.6, 416, [[0.05, 'typeFlying']], (t, _s, A, D, z) => {
    K.dk(0.1);
    K.lean(0.1, 0.7, 0.3);
    K.icon('mano', 'luz', 0.2, 1.1, { w: 'A', r: 18, dx: z * 58, dy: 0, fl: z });
    for (let i = 0; i < 5; i++) {
      const u = (t - 0.45 - i * 0.09) / 0.5;
      if (u > 0 && u < 1)
        K.gl(
          'flecha',
          mix(A.x + 60 * z, D.x, u),
          mix(A.y, D.y, u),
          10,
          z * 1.35,
          'cura',
          Math.sin(Math.PI * u),
        );
    }
    K.rings('cura', { w: 'D', t0: 1, n: 2 });
  }),
  'baton-pass': ofPieces(1.8, 584, [[0.05, 'typeFlying']], (t, s, A, _D, z) => {
    K.dk(0.25);
    const u = span(t, 0.15, 0.6),
      v = soft(span(t, 0.6, 1.05));
    s.a.x -= z * 150 * v * (1 - span(t, 1.35, 1.7));
    if (t < 1.2)
      K.ln(
        [
          [A.x + s.a.x * 0.5 + 6 - 16, A.y - 70 * Math.sin(Math.PI * u) - 20 + 8],
          [A.x + 6 + 16, A.y - 70 * Math.sin(Math.PI * u) - 20 - 8],
        ],
        6,
        'aural',
      );
    s.ghost.push({
      x: z * 40 * K.env(0.7, 1.5),
      op: 0.8 * K.env(0.7, 1.5),
      tint: ['#b0ecff', 0.9],
    });
    K.rise('brillo', 'aural', { n: 12, t0: 0.6, t1: 1.7, r: 6 });
  }),
  'belly-drum': ofPieces(
    2,
    721,
    [
      [0.05, 'charge'],
      [1.22, 'impact'],
    ],
    (t, s, A) => {
      K.dk(0.4);
      [0.15, 0.4, 0.65, 0.85, 1.02, 1.16].forEach((T, i) => {
        const e = Math.sin(Math.PI * span(t, T, T + 0.16));
        s.a.s *= 1 + 0.07 * e;
        for (const k of [-1, 1])
          K.gl(
            'puno',
            A.x + k * mix(58, 24, e),
            A.y + 22,
            11 * K.env(0.05, 1.35),
            k > 0 ? Math.PI : 0,
            'luz',
            1,
            0,
            1,
          );
        K.hit(T + 0.06, i > 3 ? 'rojo' : 'oro', {
          w: [A.x, A.y + 20],
          n: 0,
          star: 18 + i * 5,
          ring: 40 + i * 12,
          sp: 6,
          shake: 2 + i,
        });
      });
      K.aura('rojo', { t0: 1.2, t1: 1.95, size: 16, n: 34 });
      rise(3, 'rojo', 1.3, 1.95);
    },
  ),
  block: ofPieces(1.6, 703, [[0.05, 'barrier']], (t, _s, _A, D) => {
    K.dk(0.35);
    const u = out(span(t, 0.12, 0.4)),
      e = 1 - span(t, 1.35, 1.55);
    for (const k of [-1, 1])
      for (let i = 0; i < 4; i++)
        K.gl('carta', D.x + k * 62, D.foot - 14 - i * 27 * u, 14 * u * e, 1.57, 'roca', 1, i % 2);
    K.icon('cruz', 'rojo', 0.5, 1.45, { r: 24 });
    K.hit(0.42, 'roca', { n: 0, star: 0, ring: 90, sp: 12, push: 0 });
  }),
  conversion: ofPieces(1.8, 995, [[0.05, 'typePsychic']], (t, _s, A) => {
    K.dk(0.4);
    for (let i = 0; i < 30; i++) {
      const u = span(t, 0.1 + rnd(i) * 0.5, 0.6 + rnd(i) * 0.5),
        e = 1 - span(t, 1.3, 1.7),
        x = A.x + ((i % 6) - 2.5) * 21,
        y = A.foot - 10 - ((i / 6) | 0) * 24;
      K.gl(
        'carta',
        x + (1 - u) * (rnd(i + 3) - 0.5) * 220,
        y - (1 - u) * 90,
        10 * u * e,
        (1 - u) * 5,
        (['aural', 'rosa', 'oro', 'cura'] as const)[(i + Math.floor(t * 8)) % 4],
        0.85,
      );
    }
    K.tint('A', 'aural', 0.4, 0.8, 1.7);
    K.flash(1.1, 0.2);
  }),
  'conversion-2': ofPieces(1.8, 1194, [[0.05, 'typePsychic']], (t, _s, A, D) => {
    K.dk(0.4);
    for (let i = 0; i < 24; i++) {
      const u = soft(span(t, 0.1 + i * 0.025, 0.7 + i * 0.025)),
        e = 1 - span(t, 1.4, 1.7),
        q = (i / 24) * TAU + t * 3;
      K.gl(
        'gema',
        mix(D.x + (rnd(i) - 0.5) * 70, A.x + Math.cos(q) * 66, u),
        mix(D.y + (rnd(i + 5) - 0.5) * 70, A.y + Math.sin(q) * 58, u),
        9 * e,
        q,
        (['rojo', 'veneno', 'planta', 'aural'] as const)[i % 4],
      );
    }
    K.icon('escudo', 'aural', 1, 1.7, { w: 'A', r: 26 });
  }),
  copycat: ofPieces(1.7, 1176, [[0.05, 'typePsychic']], (t, s, _A, _D, z) => {
    K.dk(0.3);
    K.icon('ojo', 'oro', 0.08, 0.5, { w: 'A', r: 14, dy: -80 });
    s.ghost.push({
      x: -z * 46 * K.env(0.4, 1.5),
      op: 0.7 * K.env(0.4, 1.5),
      tint: ['#ffe57a', 0.85],
    });
    s.d.x += Math.sin(t * 9) * 8 * K.env(0.1, 0.6);
    s.a.x += Math.sin((t - 0.6) * 9) * 8 * K.env(0.7, 1.3);
    for (const w of ['A', 'D'] as const)
      K.icon('espiral', 'oro', w === 'D' ? 0.1 : 0.7, w === 'D' ? 0.65 : 1.5, {
        w,
        r: 12,
        dx: 34,
        dy: -56,
        spin: 5,
      });
  }),
  'defense-curl': ofPieces(1.5, 1468, [[0.05, 'barrier']], (t, s, A, _D, z) => {
    K.dk(0.2);
    s.a.rot = z * TAU * soft(span(t, 0.1, 0.55));
    K.size('A', 0.8, 0.15, 1.25);
    const e = K.env(0.4, 1.35);
    for (const k of [0, 1])
      K.ln(
        Array.from({ length: 21 }, (_, i) => [
          A.x + Math.cos((i / 20) * TAU) * (56 - k * 9),
          A.y + 12 + Math.sin((i / 20) * TAU) * (52 - k * 9),
        ]),
        4 * e,
        k ? 'luz' : 'lodo',
        0.8,
      );
    rise(1, 'aural', 0.75, 1.42);
  }),
  disable: ofPieces(1.8, 1450, [[0.05, 'locked']], (t, _s, _A, D) => {
    K.dk(0.45);
    K.waves('veneno', { t0: 0.1, n: 3, gap: 0.12 });
    const u = out(span(t, 0.5, 0.8)),
      e = 1 - span(t, 1.5, 1.72);
    K.ln(
      Array.from({ length: 25 }, (_, i) => [
        D.x + Math.cos((i / 24) * TAU * u - 1.57) * 48,
        D.y + Math.sin((i / 24) * TAU * u - 1.57) * 48,
      ]),
      8 * e,
      'rojo',
    );
    if (t > 0.75)
      K.ln(
        [
          [D.x - 34, D.y - 34],
          [D.x - 34 + 68 * span(t, 0.78, 0.92), D.y - 34 + 68 * span(t, 0.78, 0.92)],
        ],
        8 * e,
        'rojo',
      );
    K.tint('D', 'oscuro', 0.45, 0.7, 1.7);
  }),
  'double-team': ofPieces(1.7, 1711, [[0.05, 'typeFlying']], (t, s) => {
    K.dk(0.25);
    const e = K.env(0.1, 1.55, 0.4, 0.25);
    for (let i = 0; i < 6; i++) {
      const q = (i / 6) * TAU + t * 5;
      s.ghost.push({
        x: Math.cos(q) * 84 * e,
        y: Math.sin(q) * 14 * e,
        op: 0.55 * e,
        tint: ['#eef8fd', 0.25],
      });
    }
    s.a.op = 1 - 0.4 * e * (0.5 + 0.5 * Math.sin(t * 30));
    K.winds('viento', {
      n: 3,
      t0: 0.2,
      t1: 1.2,
      w: 2,
      amp: 0,
      len: 0.25,
      y0: (130 * s.h) / 238,
      y1: (230 * s.h) / 238,
    });
  }),
  encore: ofPieces(1.9, 1693, [[0.05, 'locked']], (t, _s, A, D) => {
    K.dk(0.45);
    for (const k of [-1, 1])
      K.gl(
        'palma',
        A.x + k * (20 + 14 * Math.abs(Math.sin(t * 11))),
        A.y - 60,
        14 * K.env(0.08, 1.1),
        k * 0.4,
        'luz',
        1,
        0,
        k,
      );
    for (const k of [-1, 1])
      K.ln(
        [
          [D.x + k * 90, -10],
          [D.x, D.foot],
        ],
        16,
        'oro',
        K.env(0.45, 1.75) * 0.32,
        1,
      );
    K.orbit('nota', 'rosa', { w: 'D', n: 4, R: 56, r: 10, t0: 0.6, t1: 1.8, rise: 1 });
    K.hop(0.7, 0.9, 14, 'D');
    K.hop(1, 1.2, 14, 'D');
    K.hop(1.3, 1.5, 14, 'D');
  }),
  endure: ofPieces(1.7, 1830, [[0.05, 'barrier']], (t, s) => {
    K.dk(0.5);
    s.a.x += Math.sin(t * 70) * 2 * K.env(0.1, 1.3);
    s.a.s *= 1 - 0.05 * K.env(0.1, 1.4);
    K.aura('rojo', { t0: 0.1, t1: 1.55, n: 26, size: 11 });
    K.wall('oro', 0.25, 1.55, { k: 'hexa', rows: 1, r: 19, d: 56 });
    K.cracks('roca', 0.3, 1.5, { w: 'A', L: 80 });
    K.icon('corazon', 'rojo', 0.7, 1.55, { w: 'A', r: 14, dy: -80, mode: 'beat' });
  }),
  'focus-energy': ofPieces(1.8, 2153, [[0.05, 'charge']], () => {
    K.dk(0.55);
    K.rise(null, 'oro', { n: 34, W: 110, h: 150, r: 9, life: 0.5, sway: 1 });
    K.rings('oro', {
      w: [K.pos('A')[0], K.pos('A')[1] + 50],
      t0: 0.2,
      n: 4,
      gap: 0.28,
      sq: 0.28,
      R1: 100,
    });
    K.icon('diana', 'oro', 0.7, 1.7, { w: 'A', r: 17, dy: -82, spin: 1 });
    K.tint('A', 'oro', 0.35, 0.3, 1.7);
  }),
  'follow-me': ofPieces(1.7, 2197, [[0.05, 'typeFairy']], (t) => {
    K.dk(0.2);
    K.icon('mano', 'oro', 0.1, 1.5, {
      w: 'A',
      r: 17,
      dx: 0,
      dy: -86,
      q: -1.57 + Math.sin(t * 9) * 0.4,
    });
    K.rings('rosa', { t0: 0.2, n: 5, gap: 0.2, R1: 130 });
    K.orbit('brillo', 'oro', { n: 5, R: 60, r: 9, t0: 0.2, t1: 1.6 });
    K.lean(0.6, 1.4, -0.12, 'D');
  }),
  glare: ofPieces(1.7, 2210, [[0.05, 'typeDragon']], (_t, s, _A, D) => {
    K.dk(0.75);
    const e = K.env(0.15, 1.2, 0.06, 0.3),
      y = (62 * s.h) / 238;
    for (const k of [-1, 1]) {
      K.gl('ojo', s.w / 2 + k * 74, y, 46 * e, k * 0.28, 'rojo');
      K.ln(
        [
          [s.w / 2 + k * 74, y],
          [D.x + k * 10, D.y - 10],
        ],
        5,
        'oro',
        K.env(0.4, 0.9),
      );
    }
    K.flash(0.4, 0.4);
    K.tint('D', 'oro', 0.5, 0.45, 1.6);
    K.crackle(0.6, 1.55, { n: 4, R: 40 });
  }),
  growl: ofPieces(1.4, 2347, [[0.05, 'typeDark']], (t, _s, A, _D, z) => {
    K.dk(0.1);
    K.sway(0.1, 0.7, 2, 50);
    for (let i = 0; i < 4; i++) {
      const a = (t - 0.12 - i * 0.13) / 0.45;
      if (a > 0 && a < 1)
        for (const k of [-0.4, 0, 0.4])
          K.ln(
            [
              [A.mx + z * (14 + 60 * a), A.my + k * 60 * (0.4 + a)],
              [A.mx + z * (34 + 70 * a), A.my + k * 86 * (0.4 + a)],
            ],
            4 * (1 - a),
            'luz',
          );
    }
    K.sway(0.4, 1, 2, 30, 'D');
    fall(1, 'rojo', 0.7, 1.3);
  }),
  growth: ofPieces(1.8, 2515, [[0.05, 'charge']], (t, _s, A) => {
    K.dk(0.2);
    K.size('A', 1.2, 0.3, 1.6);
    for (let i = 0; i < 6; i++) {
      const u = out(span(t, 0.15 + i * 0.07, 0.5 + i * 0.07)) * (1 - span(t, 1.5, 1.75)),
        x = A.x + (i - 2.5) * 32;
      K.ln(
        [
          [x, A.foot],
          [x + 4, A.foot - 34 * u],
        ],
        3.4 * u,
        'planta',
        1,
        i % 2,
      );
      K.gl('hoja', x + 9, A.foot - 34 * u, 9 * u, 0.9, 'planta');
      K.gl('hoja', x - 4, A.foot - 28 * u, 8 * u, -0.9, 'planta');
    }
    K.rise('brillo', 'cura', { n: 10, t0: 0.4, r: 5 });
    rise(2, 'planta', 1, 1.72);
  }),
  harden: ofPieces(1.4, 2652, [[0.05, 'barrier']], (t, _s, A) => {
    K.dk(0.25);
    K.tint('A', 'metal', 0.75, 0.12, 1.25, 2);
    const w = span(t, 0.45, 0.8);
    if (w > 0 && w < 1)
      K.ln(
        [
          [A.x - 60 + 120 * w, A.foot - 8],
          [A.x - 34 + 120 * w, A.y - 60],
        ],
        7,
        'luz',
      );
    K.hit(0.3, 'metal', { w: 'A', n: 0, star: 0, ring: 70, shake: 2, sp: 10 });
    rise(1, 'aural', 0.75, 1.32);
  }),
  'helping-hand': ofPieces(
    1.6,
    2975,
    [
      [0.05, 'typeFairy'],
      [0.35, 'impact'],
      [0.65, 'impact'],
    ],
    (t, _s, A) => {
      K.dk(0.2);
      const c = Math.abs(Math.sin(span(t, 0.2, 0.8) * Math.PI * 2));
      for (const k of [-1, 1])
        K.gl(
          'palma',
          A.x + k * (14 + 34 * c),
          A.y - 72,
          17 * K.env(0.08, 1.1),
          k * 0.5,
          'oro',
          1,
          0,
          k,
        );
      for (const T of [0.35, 0.65])
        K.hit(T, 'oro', { w: [A.x, A.y - 72], n: 0, star: 24, ring: 40, sp: 10, shake: 1 });
      K.aura('oro', { t0: 0.8, t1: 1.55, n: 24 });
    },
  ),
  howl: ofPieces(1.8, 2864, [[0.05, 'typeDragon']], (t, s, A, _D, z) => {
    K.dk(0.6);
    s.a.rot = -z * 0.24 * K.env(0.12, 1.4);
    // Lower on a phone, where the box of HP would hide it
    K.gl('luna', s.w / 2, 40 + Math.max(0, s.h - 238) * 0.4, 18 * K.env(0.05, 1.7), 0, 'oro', 1, 1);
    for (let i = 0; i < 5; i++) {
      const a = (t - 0.25 - i * 0.17) / 0.7;
      if (a > 0 && a < 1)
        K.ln(
          Array.from({ length: 11 }, (_, k) => {
            const q = -1.57 + (k / 10 - 0.5) * 1.5;
            return [A.x + z * 16 + Math.cos(q) * 120 * a, A.y - 40 + Math.sin(q) * 130 * a];
          }),
          4.4 * (1 - a),
          'aural',
        );
    }
    rise(1, 'rojo', 1.05, 1.72);
  }),
  'laser-focus': ofPieces(1.7, 3218, [[0.05, 'charge']], (t, _s, A, D) => {
    K.dk(0.65);
    const u = soft(span(t, 0.15, 0.7)),
      e = K.env(0.1, 1.55);
    for (let i = 0; i < 4; i++) {
      const q = (i * TAU) / 4 + (1 - u) * 2,
        R = mix(110, 38, u);
      K.ln(
        [
          [D.x + Math.cos(q) * R, D.y + Math.sin(q) * R],
          [D.x + Math.cos(q) * (R + 26), D.y + Math.sin(q) * (R + 26)],
        ],
        5,
        'rojo',
        e,
      );
    }
    K.ln(
      [
        [A.mx, A.my],
        [D.x, D.y],
      ],
      1.8,
      'rojo',
      e * (0.6 + 0.4 * Math.sin(t * 40)),
    );
    K.gl('bola', D.x, D.y, 6 * e, 0, 'rojo');
  }),
  leer: ofPieces(1.4, 3138, [[0.05, 'typeDark']], () => {
    K.dk(0.45);
    for (const k of [-1, 1])
      K.icon('ojo', 'luz', 0.1, 0.95, { w: 'A', r: 15, dx: k * 20, dy: -78, q: k * 0.35 });
    K.icon('brillo', 'luz', 0.35, 0.8, { w: 'A', r: 18, dx: 24, dy: -86, spin: 4 });
    K.sway(0.55, 1.05, 2.5, 50, 'D');
    fall(1, 'aural', 0.65, 1.32);
  }),
  'lock-on': ofPieces(1.7, 3368, [[0.05, 'charge']], (t, _s, _A, D) => {
    K.dk(0.5);
    const u = soft(span(t, 0.1, 0.75)),
      e = K.env(0.08, 1.6);
    K.gl(
      'diana',
      mix(D.x - 110, D.x, u) + Math.sin(t * 9) * 30 * (1 - u),
      mix(D.y + 60, D.y, u),
      mix(44, 27, u) * e,
      t * 1.4,
      'cura',
    );
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const R = mix(92, 52, u);
      K.ln(
        [
          [D.x + a * R, D.y + b * (R - 18)],
          [D.x + a * R, D.y + b * R],
          [D.x + a * (R - 18), D.y + b * R],
        ],
        4,
        'cura',
        e,
      );
    }
    if (t > 0.8) K.gl('bola', D.x, D.y, 5 * e * (Math.floor(t * 10) % 2), 0, 'rojo');
  }),
  'lovely-kiss': ofPieces(1.9, 3629, [[0.05, 'love']], () => {
    K.dk(0.45);
    K.icon('labios', 'rojo', 0.08, 0.4, { w: 'A', r: 18, dy: -70 });
    K.shots('labios', 'rojo', {
      n: 1,
      t0: 0.35,
      fl: 0.5,
      r: 24,
      arc: 30,
      spr: 0,
      face: 0,
      pop: 0,
      e: soft,
    });
    K.hit(0.85, 'rosa', { n: 0, star: 0, ring: 70, sp: 16, push: 0, shake: 0 });
    K.orbit('corazon', 'sombra', { w: 'D', n: 5, R: 50, r: 10, t0: 0.9, t1: 1.8 });
    K.icon('zeta', 'aural', 1.2, 1.88, { r: 13, dx: 30, dy: -50, mode: 'float' });
    K.lean(1, 1.88, -0.18, 'D');
  }),
  'mean-look': ofPieces(1.8, 3704, [[0.05, 'typeDragon']], (_t, s, _A, D) => {
    K.dk(0.85);
    const e = K.env(0.12, 1.6, 0.15, 0.3),
      y = (44 * s.h) / 238;
    K.gl('ojo', D.x, y, 60 * e, 0, 'sombra', 1, 1);
    for (let i = 0; i < 7; i++)
      K.ln(
        [
          [D.x, y + 4],
          [D.x + (i - 3) * 30, D.foot],
        ],
        4,
        'sombra',
        e * 0.6,
        i % 2,
      );
    K.rings('sombra', { w: [D.x, D.foot - 4], t0: 0.5, n: 3, sq: 0.28, R0: 110, R1: 40 });
    K.icon('candado', 'sombra', 0.9, 1.65, { r: 14, dy: 10 });
  }),
  metronome: ofPieces(
    2,
    3841,
    [
      [0.05, 'daze'],
      [1.35, 'impact'],
    ],
    (t, _s, A) => {
      K.dk(0.35);
      const q = Math.sin(t * 9) * 0.7 * (1 - span(t, 1.2, 1.35));
      K.gl(
        'mano',
        A.x + Math.sin(q) * 40,
        A.y - 78 - Math.cos(q) * 8,
        19 * K.env(0.06, 1.5),
        -1.57 + q,
        'luz',
      );
      (['rayo', 'gota', 'hoja', 'estrella', 'corazon', 'cristal'] as const).forEach((k, i) => {
        const a = (i / 6) * TAU + t * 3,
          on = Math.floor(t * 9) % 6 === i || (t > 1.35 && i === 3);
        K.gl(
          k,
          A.x + Math.cos(a) * 92,
          A.y - 20 + Math.sin(a) * 60,
          (on ? 15 : 9) * K.env(0.2, 1.8),
          0,
          (['elec', 'agua', 'planta', 'oro', 'hada', 'hielo'] as const)[i],
          on ? 1 : 0.55,
        );
      });
      K.flash(1.35, 0.5);
      K.hit(1.35, 'oro', { w: 'A', n: 0, star: 50, ring: 100, sp: 24, shake: 2 });
    },
  ),
  mimic: ofPieces(1.8, 3854, [[0.05, 'typePsychic']], (t, _s, A, D) => {
    K.dk(0.35);
    const u = soft(span(t, 0.35, 0.95));
    K.icon('duda', 'rosa', 0.06, 0.45, { w: 'A', r: 14, dy: -80 });
    K.gl(
      'carta',
      mix(D.x, A.x, u),
      mix(D.y, A.y - 20, u) - Math.sin(u * Math.PI) * 60,
      19 * K.env(0.12, 1.6),
      u * TAU,
      'aural',
    );
    for (let i = 1; i < 6; i++) {
      const w = Math.max(0, u - i * 0.04);
      if (u > 0 && u < 1)
        K.F(
          mix(D.x, A.x, w),
          mix(D.y, A.y - 20, w) - Math.sin(w * Math.PI) * 60,
          9 - i,
          i / 6,
          'aural',
        );
    }
    K.rings('aural', { t0: 0.95, n: 2 });
  }),
  minimize: ofPieces(1.6, 4084, [[0.05, 'typeFlying']], (t, _s, A) => {
    K.dk(0.25);
    K.size('A', 0.45, 0.2, 1.3);
    K.rings('rosa', { t0: 0.12, n: 3, R0: 100, R1: 20, gap: 0.13, len: 0.4 });
    for (let i = 0; i < 4; i++) {
      const q = (i * TAU) / 4 + 0.78,
        u = (t * 2 + i * 0.1) % 1;
      K.gl(
        'flecha',
        A.x + Math.cos(q) * mix(92, 46, u),
        A.y + Math.sin(q) * mix(80, 40, u),
        10 * K.env(0.1, 1),
        q - 1.57,
        'rosa',
        1 - u,
      );
    }
  }),
  'perish-song': ofPieces(2.4, 4314, [[0.05, 'curse']], (t, _s, A) => {
    K.dk(0.85);
    for (let i = 0; i < 14; i++) {
      const u = (t - 0.1 - i * 0.08) / 1.1,
        k = i % 2 ? 1 : -1;
      if (u > 0 && u < 1)
        K.gl(
          'nota',
          A.x + k * 180 * u + Math.sin(u * 8 + i) * 20,
          A.y - 30 - 120 * Math.sin(u * 2.2),
          12,
          Math.sin(t * 4 + i) * 0.4,
          i % 3 ? 'sombra' : 'rojo',
          1 - u * 0.5,
        );
    }
    K.rings('sombra', { t0: 0.3, n: 5, gap: 0.25, R1: 280, len: 0.9 });
    for (const w of ['A', 'D'] as const) {
      K.icon('calavera', 'sombra', 1.1, 2.3, { w, r: 17, dy: -78 });
      for (let i = 0; i < 3; i++) {
        const [x, y] = K.pos(w);
        K.gl('bola', x + (i - 1) * 20, y - 48, 5 * K.env(1.3 + i * 0.1, 2.3), 0, 'rojo');
      }
    }
    K.wash('sombra', 0.2, 0.2, 2.3);
  }),
  'play-nice': ofPieces(1.6, 4389, [[0.05, 'typeFairy']], (_t, _s, _A, _D, z) => {
    K.dk(0.05);
    K.hop(0.1, 0.3, 10);
    K.hop(0.35, 0.55, 10);
    K.shots('flor', 'hada', {
      n: 4,
      t0: 0.15,
      gap: 0.12,
      fl: 0.5,
      r: 11,
      arc: 46,
      spr: 60,
      spin: 4,
      pop: 0.4,
    });
    K.icon('mano', 'luz', 0.1, 1, { w: 'A', r: 14, dx: z * 52, dy: -10, fl: z });
    K.icon('corazon', 'hada', 0.85, 1.5, { r: 14, dy: -56 });
  }),
  'psych-up': ofPieces(1.8, 4495, [[0.05, 'charge']], () => {
    K.dk(0.4);
    K.drain('oro', { k: 'flecha', n: 7, t0: 0.15, t1: 0.7, r: 10, arc: 40 });
    K.icon('espiral', 'oro', 0.1, 0.8, { r: 20, spin: 5 });
    K.icon('espiral', 'oro', 0.85, 1.7, { w: 'A', r: 24, spin: -5 });
    K.tint('A', 'oro', 0.4, 0.85, 1.7);
  }),
  recover: ofPieces(
    1.8,
    4601,
    [
      [0.05, 'statusHealed'],
      [1, 'healing'],
    ],
    () => {
      K.dk(0.3);
      K.gather('cura', 0.05, 0.9, { R: 110, n: 30, r: 4 });
      K.rings('cura', { t0: 0.1, n: 3, R0: 110, R1: 18, gap: 0.22 });
      K.flash(1, 0.2);
      K.tint('A', 'luz', 0.7, 0.8, 1.3, 4);
      K.rings('cura', { t0: 1, n: 2, R1: 100 });
      K.heal(1, 1.75);
    },
  ),
  recycle: ofPieces(
    1.7,
    4738,
    [
      [0.05, 'typePsychic'],
      [1, 'impact'],
    ],
    (t, _s, A) => {
      K.dk(0.2);
      const e = K.env(0.1, 1.3),
        q0 = t * 4;
      for (let i = 0; i < 3; i++) {
        const q = q0 + (i * TAU) / 3;
        K.ln(
          Array.from({ length: 9 }, (_, k) => [
            A.x + Math.cos(q + (k / 8) * 1.5) * 44,
            A.y - 14 + Math.sin(q + (k / 8) * 1.5) * 44,
          ]),
          6 * e,
          'cura',
        );
        K.gl(
          'flecha',
          A.x + Math.cos(q + 1.65) * 44,
          A.y - 14 + Math.sin(q + 1.65) * 44,
          11 * e,
          q + 1.65 + Math.PI,
          'cura',
        );
      }
      K.gl('bayas', A.x, A.y - 14, 15 * out(span(t, 0.7, 1)) * (1 - span(t, 1.5, 1.68)), 0, 'rojo');
      K.hit(1, 'cura', { w: [A.x, A.y - 14], n: 0, star: 26, ring: 60, sp: 12, shake: 0 });
    },
  ),
  'reflect-type': ofPieces(1.8, 5030, [[0.05, 'typePsychic']], (t, _s, A, D) => {
    K.dk(0.4);
    K.icon('carta', 'metal', 0.1, 0.7, { r: 34 });
    K.icon('brillo', 'luz', 0.3, 0.7, { r: 14, dx: 16, dy: -24 });
    K.beam('aural', 0.45, 0.95, { w: 0 });
    for (let i = 0; i < 12; i++) {
      const u = soft(cl((t - 0.5 - i * 0.03) / 0.5));
      if (u > 0 && u < 1)
        K.gl(
          'hexa',
          mix(D.x, A.x, u),
          mix(D.y, A.y, u) + Math.sin(u * 7 + i) * 22,
          9,
          u * 5,
          (['rojo', 'oro', 'cura', 'aural', 'veneno', 'rosa'] as const)[i % 6],
        );
    }
    (['rojo', 'oro', 'cura', 'aural', 'veneno', 'rosa'] as const).forEach((c, i) =>
      K.tint('A', c, 0.6, 0.95 + i * 0.1, 1.1 + i * 0.1),
    );
    K.rings('metal', { t0: 1, n: 2 });
  }),
  roar: ofPieces(1.8, 4919, [[0.05, 'typeDragon']], (t, s, A, D, z) => {
    K.dk(0.5);
    K.size('A', 1.18, 0.08, 1);
    for (let i = 0; i < 9; i++) {
      const a = (t - 0.2 - i * 0.07) / 0.45;
      if (a > 0 && a < 1) {
        const q = (rnd(i) - 0.5) * 1.4;
        K.ln(
          [
            [A.mx + z * Math.cos(q) * 60 * a, A.my + Math.sin(q) * 60 * a - 10 * a],
            [A.mx + z * Math.cos(q) * 330 * a, A.my + Math.sin(q) * 260 * a - 60 * a],
          ],
          7 * (1 - a),
          i % 2 ? 'rojo' : 'oro',
        );
      }
    }
    K.quake(0.2, 1, 8);
    s.d.x += z * 170 * inn(span(t, 0.7, 1.05)) * (1 - span(t, 1.45, 1.7));
    s.d.op = 1 - K.env(0.95, 1.65, 0.12, 0.2);
    K.icon('aviso', 'rojo', 0.4, 0.75, { r: 14, dy: -58 });
    K.clouds('arena', { w: [D.x, D.foot - 6], t0: 0.75, t1: 1.5, n: 6, W: 120, H: 8, r: 11 });
  }),
  safeguard: ofPieces(1.9, 5211, [[0.05, 'typeFairy']], (t, _s, A) => {
    K.dk(0.35);
    const u = out(span(t, 0.15, 0.7)),
      e = 1 - span(t, 1.6, 1.85);
    for (let i = 0; i < 7; i++) {
      const x = A.x - 66 + i * 22;
      K.ln(
        Array.from({ length: 9 }, (_, k) => [
          x + Math.sin(k * 0.8 + t * 4 + i) * 5,
          A.foot - 134 + (k / 8) * 132 * u,
        ]),
        7 * e,
        i % 2 ? 'aural' : 'cura',
        0.45,
        i % 2,
      );
    }
    K.orbit('brillo', 'luz', { n: 6, R: 74, r: 8, t0: 0.5, t1: 1.8, dy: -10 });
    K.rings('aural', { w: [A.x, A.foot - 4], t0: 0.3, n: 2, sq: 0.28, R1: 100 });
  }),
  'scary-face': ofPieces(1.7, 5379, [[0.05, 'typeDragon']], (t, s) => {
    K.dk(0.85);
    const e = K.env(0.14, 1.2, 0.06, 0.3),
      k = 1 + 0.06 * Math.sin(t * 40),
      y = (96 * s.h) / 238;
    K.gl('mascara', s.w / 2, y, 84 * e * k, 0, 'sombra', 0.95, 1);
    for (const v of [-1, 1]) K.F(s.w / 2 + v * 37, y - 16, 9 * e, 0.5, 'n');
    K.quake(0.14, 0.6, 4);
    K.sway(0.35, 1.3, 3, 60, 'D');
    K.size('D', 0.9, 0.35, 1.4);
    fall(2, 'aural', 0.9, 1.6);
  }),
  screech: ofPieces(1.7, 5423, [[0.05, 'daze']], (t, s, A, D) => {
    K.dk(0.4);
    for (let i = 0; i < 7; i++) {
      const a = (t - 0.12 - i * 0.1) / 0.45;
      if (a > 0 && a < 1)
        K.ln(
          Array.from({ length: 12 }, (_, k) => [
            mix(A.mx, D.x, a) + (k % 2 ? 12 : -12) * (0.4 + a),
            mix(A.my, D.y, a) + (k / 11 - 0.5) * 110 * (0.3 + a),
          ]),
          3.2,
          i % 2 ? 'rojo' : 'acido',
          1 - a * 0.3,
        );
    }
    s.wobble = 3 * K.env(0.3, 1.1);
    K.sway(0.5, 1.2, 4, 80, 'D');
    fall(2, 'rojo', 1, 1.6);
  }),
  'shell-smash': ofPieces(
    1.9,
    5684,
    [
      [0.05, 'shatter'],
      [0.45, 'cut'],
      [0.59, 'cut'],
      [0.72, 'cut'],
    ],
    (t, _s, A) => {
      K.dk(0.5);
      K.tint('A', 'roca', 0.9, 0.08, 0.72, 1);
      K.sway(0.2, 0.7, 3, 60);
      K.cuts('luz', {
        t0: 0.45,
        n: 3,
        gap: 0.07,
        q: 0.8,
        dq: 1.4,
        L: 40,
        w: 5,
        c: 0,
        len: 0.4,
        at: 'A',
      });
      K.hit(0.72, 'roca', {
        w: 'A',
        R: 120,
        n: 14,
        star: 60,
        ring: 110,
        sp: 24,
        flash: 0.5,
        shake: 8,
      });
      for (let i = 0; i < 14; i++) {
        const u = span(t, 0.72, 1.4),
          q = (i / 14) * TAU;
        if (u > 0 && u < 1)
          K.gl(
            'piedra',
            A.x + Math.cos(q) * 170 * out(u),
            A.y + Math.sin(q) * 110 * out(u) + 80 * u * u,
            13 * (1 - u * 0.5),
            u * 8 + i,
            'roca',
          );
      }
      K.aura('rojo', { t0: 0.8, t1: 1.8, size: 15, n: 32 });
      rise(3, 'rojo', 1.05, 1.82);
    },
  ),
  sing: ofPieces(2, 5604, [[0.05, 'doze']], (t, _s, A, D) => {
    K.dk(0.3);
    K.lean(0.1, 0.6, 0.16);
    K.lean(0.6, 1.1, -0.16);
    for (let k = 0; k < 3; k++)
      K.ln(
        Array.from({ length: 19 }, (_, i) => {
          const v = (i / 18) * soft(span(t, 0.1, 0.7));
          return [
            mix(A.mx, D.x, v),
            mix(A.my, D.y, v) + Math.sin(v * 7 - t * 4) * 16 + (k - 1) * 9,
          ];
        }),
        2,
        'aural',
        0.6 * K.env(0.1, 1.7),
      );
    K.shots('nota', 'aural', {
      n: 7,
      t0: 0.15,
      gap: 0.13,
      fl: 0.65,
      r: 12,
      arc: 20,
      spr: 50,
      face: 0,
      pop: 0.4,
    });
    K.icon('zeta', 'aural', 1.2, 1.95, { r: 13, dx: 30, dy: -48, mode: 'float' });
    K.lean(1.1, 1.95, -0.2, 'D');
  }),
  'slack-off': ofPieces(
    1.9,
    5896,
    [
      [0.05, 'statusHealed'],
      [0.9, 'healing'],
    ],
    (t, s, A, _D, z) => {
      K.dk(0.05);
      s.a.rot = -z * 0.5 * K.env(0.12, 1.7, 0.35, 0.3);
      s.a.y += 8 * K.env(0.12, 1.7, 0.35, 0.3);
      for (let i = 0; i < 3; i++) {
        const u = (t - 0.4 - i * 0.3) / 0.8;
        if (u > 0 && u < 1)
          K.gl(
            'burbuja',
            A.x + 30 * z + Math.sin(u * 6 + i) * 10,
            A.y - 40 - u * 60,
            6 + u * 9,
            0,
            'aural',
            1 - u * 0.5,
          );
      }
      K.gl('nube', A.x, Math.max(40, A.y - 132), 24 * K.env(0.2, 1.7), 0, 'luz', 0.9, 1);
      K.heal(0.9, 1.85);
    },
  ),
  'sleep-talk': ofPieces(1.9, 6064, [[0.05, 'typePsychic']], (_t, s, _A, _D, z) => {
    K.dk(0.55);
    s.a.rot = -z * 0.24 * K.env(0.05, 1.8);
    K.icon('nube', 'luz', 0.2, 1.7, { w: 'A', r: 30, dx: 30 * z, dy: -86 });
    (
      [
        ['duda', 'veneno'],
        ['aviso', 'rojo'],
        ['estrella', 'oro'],
      ] as const
    ).forEach(([k, c], i) =>
      K.icon(k, c, 0.45 + i * 0.35, 0.8 + i * 0.35, { w: 'A', r: 11, dx: 30 * z, dy: -84 }),
    );
    K.icon('zeta', 'aural', 0.1, 1.7, { w: 'A', r: 9, dx: -26 * z, dy: -62, mode: 'float' });
  }),
  smokescreen: ofPieces(1.8, 6232, [[0.05, 'typeFire']], () => {
    K.dk(0.2);
    K.ball('oscuro', 0.15, 0.5, { r: 11, arc: 50, tail: 3, k: 'bola' });
    K.hit(0.5, 'oscuro', { n: 0, star: 0, ring: 60, sp: 8, push: 0 });
    K.clouds('oscuro', { t0: 0.5, t1: 1.75, n: 18, r: 21, W: 170, H: 90, from: 'D' });
  }),
  'soft-boiled': ofPieces(
    1.9,
    6369,
    [
      [0.05, 'statusHealed'],
      [0.72, 'impact'],
      [1, 'healing'],
    ],
    (t, _s, A) => {
      K.dk(0.2);
      const c = span(t, 0.7, 0.75),
        u = span(t, 0.1, 0.35);
      if (!c)
        K.gl(
          'huevo',
          A.x,
          A.y - 72 - 6 * Math.abs(Math.sin(t * 9)),
          20 * u,
          Math.sin(t * 24) * 0.2,
          'luz',
        );
      else
        for (const k of [-1, 1]) {
          const v = span(t, 0.72, 1.2);
          K.gl(
            'luna',
            A.x + k * (8 + 50 * v),
            A.y - 72 + 60 * v * v,
            15 * (1 - v),
            k * v * 3,
            'luz',
          );
        }
      K.hit(0.72, 'oro', { w: [A.x, A.y - 72], n: 0, star: 34, ring: 60, sp: 18, shake: 1 });
      K.rain('brillo', 'oro', {
        w: 'A',
        n: 16,
        t0: 0.75,
        t1: 1.2,
        r: 6,
        fl: 0.5,
        slant: 0,
        pop: 0,
        h: 50,
      });
      K.heal(1, 1.85);
    },
  ),
  splash: ofPieces(1.7, 6351, [[0.05, 'typeWater']], (t, s, A, _D, z) => {
    K.dk(0);
    [0.1, 0.5, 0.9].forEach((T, i) => {
      K.hop(T, T + 0.34, 44);
      s.a.rot += z * (i % 2 ? -0.5 : 0.5) * Math.sin(Math.PI * span(t, T, T + 0.34));
      K.burst(T + 0.34, A.x, A.foot - 4, {
        n: 9,
        R: 56,
        size: 7,
        ang: -1.57,
        open: 2.2,
        p: 'agua',
        life: 0.35,
        seed: i * 9,
      });
    });
    K.icon('duda', 'luz', 1.25, 1.65, { r: 12, dy: -58 });
  }),
  stockpile: ofPieces(1.7, 6581, [[0.05, 'charge']], (t, _s, A) => {
    K.dk(0.25);
    [0, 1, 2].forEach((i) => {
      const u = inn(span(t, 0.1 + i * 0.22, 0.38 + i * 0.22));
      if (u < 1 && t > 0.1 + i * 0.22)
        K.gl('bola', A.x + (i - 1) * 90 * (1 - u), mix(-10, A.y, u), 15 * (1 - u * 0.3), 0, 'oro');
      K.hit(0.38 + i * 0.22, 'oro', { w: 'A', n: 0, star: 0, ring: 50 + i * 14, sp: 8, shake: 1 });
    });
    K.size('A', 1.16, 0.8, 1.55);
    rise(2, 'aural', 1, 1.62);
  }),
  supersonic: ofPieces(1.7, 6749, [[0.05, 'daze']], (t, s, A, D) => {
    K.dk(0.35);
    for (let i = 0; i < 9; i++) {
      const a = (t - 0.1 - i * 0.08) / 0.4;
      if (a > 0 && a < 1)
        s.front.ring.push([
          mix(A.mx, D.x, a),
          mix(A.my, D.y, a),
          7 + 30 * a,
          1.5,
          0.5,
          i % 2 ? 'aural' : 'veneno',
        ]);
    }
    s.wobble = 1.6 * K.env(0.3, 1.1);
    K.orbit('espiral', 'veneno', { w: 'D', n: 3, R: 42, dy: -48, r: 9, t0: 0.7, t1: 1.65 });
    K.sway(0.6, 1.4, 5, 14, 'D');
  }),
  swagger: ofPieces(1.8, 6793, [[0.05, 'typeDark']], (_t, _s, _A, D) => {
    K.dk(0.25);
    K.size('A', 1.14, 0.1, 1);
    K.lean(0.1, 0.9, -0.2);
    K.icon('estrella', 'oro', 0.1, 0.9, { w: 'A', r: 15, dy: -90, spin: 2 });
    K.shots('nube', 'rojo', {
      n: 2,
      t0: 0.35,
      gap: 0.14,
      fl: 0.4,
      r: 13,
      arc: 30,
      spr: 20,
      face: 0,
      pop: 0.5,
    });
    K.tint('D', 'rojo', 0.55, 0.8, 1.7);
    K.clouds('rojo', { w: [D.x, D.y - 56], t0: 0.85, t1: 1.6, n: 4, W: 60, H: 10, r: 8 });
    K.orbit('espiral', 'oro', { w: 'D', n: 2, R: 36, dy: -46, r: 8, t0: 1.05, t1: 1.75 });
  }),
  swallow: ofPieces(
    1.7,
    6930,
    [
      [0.05, 'typeNormal'],
      [0.85, 'healing'],
    ],
    (t, s) => {
      K.dk(0.2);
      K.orbit('bola', 'oro', { n: 3, R: 70, r: 12, sq: 0.8, spd: 6, t0: 0.05, t1: 0.65, close: 1 });
      s.a.s *= 1 + 0.14 * Math.sin(Math.PI * span(t, 0.6, 0.85));
      K.rings('cura', { t0: 0.72, n: 3, gap: 0.12, R1: 84 });
      K.heal(0.85, 1.65);
    },
  ),
  'sweet-scent': ofPieces(1.9, 7191, [[0.05, 'typeFairy']], (_t, s) => {
    K.dk(0.05);
    K.orbit('flor', 'hada', { n: 5, R: 56, r: 10, t0: 0.05, t1: 1.2, spin: 2 });
    K.jet('hada', { k: 'petalo', t0: 0.2, t1: 1.2, r0: 6, r1: 9, spr: 90, n: 24, amp: 22, arc: 0 });
    K.winds('rosa', {
      n: 4,
      t0: 0.2,
      t1: 1.4,
      w: 2.4,
      amp: 20,
      len: 0.7,
      y0: (60 * s.h) / 238,
      y1: (200 * s.h) / 238,
    });
    K.lean(0.9, 1.7, -0.12, 'D');
    fall(1, 'hada', 1.15, 1.8);
  }),
  'swords-dance': ofPieces(
    2,
    7359,
    [
      [0.1, 'cut'],
      [0.5, 'cut'],
      [0.9, 'cut'],
      [1.25, 'typeSteel'],
    ],
    (t, _s, A) => {
      K.dk(0.5);
      const e = K.env(0.08, 1.6, 0.2, 0.2);
      for (let i = 0; i < 6; i++) {
        const q = (i / 6) * TAU + t * 6,
          Z = Math.sin(q),
          c = span(t, 1.05, 1.25);
        K.gl(
          'espada',
          A.x + Math.cos(q) * mix(78, 20, c),
          A.y + Z * mix(26, 8, c) - 10 - 60 * c,
          21 * e,
          mix(q + 1.57, Math.PI * 2, c),
          'metal',
          1,
          Z < 0,
        );
      }
      K.hit(1.25, 'metal', {
        w: [A.x, A.y - 70],
        n: 0,
        star: 40,
        ring: 80,
        sp: 24,
        shake: 3,
        flash: 0.2,
      });
      K.spin(0.2, 1, 2);
      rise(2, 'rojo', 1.3, 1.95);
    },
  ),
  'tail-whip': ofPieces(1.4, 7403, [[0.05, 'typeFairy']], (t, s, A, _D, z) => {
    K.dk(0.02);
    s.a.rot = Math.sin(t * 17) * 0.16 * K.env(0.08, 1);
    const e = K.env(0.1, 1);
    K.ln(
      Array.from({ length: 9 }, (_, i) => [
        A.x + z * (30 + i * 5),
        A.y + 30 - i * 5 + Math.sin(t * 17 + i * 0.35) * i * 3,
      ]),
      9 * e,
      'luz',
    );
    for (const k of [-1, 1])
      K.ln(
        Array.from({ length: 7 }, (_, i) => [
          A.x + z * 84 + Math.cos((i / 6) * 1.6 + k) * 20,
          A.y - 8 + k * 18 + Math.sin((i / 6) * 1.6 + k) * 14,
        ]),
        2,
        'luz',
        e * 0.7,
      );
    fall(1, 'aural', 0.7, 1.32);
  }),
  'teeter-dance': ofPieces(2, 7633, [[0.05, 'daze']], (t, s) => {
    K.dk(0.3);
    s.a.x += Math.sin(t * 6) * 30 * K.env(0.05, 1.6);
    s.a.rot = Math.sin(t * 6 + 1) * 0.4 * K.env(0.05, 1.6);
    s.d.x += Math.sin(t * 6 + 2) * 18 * K.env(0.7, 1.8);
    s.d.rot = Math.sin(t * 6 + 3) * 0.28 * K.env(0.7, 1.8);
    s.wobble = 2 * K.env(0.4, 1.8);
    for (let i = 0; i < 9; i++)
      K.gl(
        'nota',
        ((40 + i * 54) * s.w) / 512,
        (60 * s.h) / 238 + Math.sin(t * 5 + i * 1.3) * 34,
        11 * K.env(0.1, 1.8),
        Math.sin(t * 6 + i) * 0.5,
        (['rosa', 'oro', 'aural', 'cura'] as const)[i % 4],
      );
    K.orbit('espiral', 'rosa', { w: 'D', n: 3, R: 40, dy: -46, r: 9, t0: 0.9, t1: 1.9 });
  }),
  tickle: ofPieces(1.6, 7584, [[0.05, 'typeFairy']], (t, _s, _A, D) => {
    K.dk(0.02);
    K.run(0.08, 0.32, 1.1, 1.42, { gap: 66 });
    for (const k of [-1, 1])
      K.gl(
        'pluma',
        D.x + k * (30 + Math.sin(t * 34) * 9),
        D.y + 8 + Math.cos(t * 28 + k) * 13,
        19 * K.env(0.3, 1.1),
        k * 0.9 + Math.sin(t * 34) * 0.3,
        'hada',
      );
    K.sway(0.38, 1.15, 5, 46, 'D');
    K.hop(0.5, 0.65, 8, 'D');
    K.hop(0.8, 0.95, 8, 'D');
    fall(2, 'hada', 1, 1.52);
  }),
  transform: ofPieces(
    2,
    7814,
    [
      [0.05, 'typePsychic'],
      [1.45, 'impact'],
    ],
    (t, s, A) => {
      K.dk(0.5);
      const e = K.env(0.15, 1.6, 0.4, 0.25);
      s.a.op = 1 - 0.85 * e;
      for (let i = 0; i < 22; i++) {
        const q = (i / 22) * TAU,
          w = 1 + 0.2 * Math.sin(q * 3 + t * 9);
        K.F(A.x + Math.cos(q) * 44 * w, A.y + 6 + Math.sin(q) * 44 * w, 24 * e, 0.1, 'rosa', i % 2);
      }
      K.F(A.x, A.y + 6, 50 * e, 0.1, 'rosa');
      for (const k of [-1, 1]) K.gl('bola', A.x + k * 15, A.y - 6, 4 * e, 0, 'sombra');
      K.ln(
        [
          [A.x - 9, A.y + 14],
          [A.x + 9, A.y + 14],
        ],
        2.4 * e,
        'sombra',
      );
      K.drain('rosa', { n: 8, t0: 0.4, t1: 0.8, r: 6 });
      K.flash(1.45, 0.7);
      K.hit(1.45, 'rosa', { w: 'A', n: 0, star: 50, ring: 110, sp: 26, shake: 3 });
    },
  ),
  whirlwind: ofPieces(1.9, 7951, [[0.05, 'typeFlying']], (t, s, A, _D, z) => {
    K.dk(0.2);
    K.winds('viento', { n: 10, t0: 0.08, t1: 1.3, w: 4, amp: 10, len: 0.4 });
    K.tornado('viento', { t0: 0.25, t1: 1.3, R1: 70, r: 7, turns: 3 });
    const u = inn(span(t, 0.75, 1.15));
    s.d.y -= 90 * u * (1 - span(t, 1.5, 1.8));
    s.d.x += z * 170 * u * (1 - span(t, 1.5, 1.8));
    s.d.rot = z * 9 * u * (1 - span(t, 1.5, 1.8));
    s.d.op = 1 - K.env(1, 1.75, 0.12, 0.22);
    K.clouds('viento', { w: [A.x, A.foot - 6], t0: 0.1, t1: 0.9, n: 5, W: 90, H: 8, r: 9 });
  }),
  'work-up': ofPieces(1.6, 8026, [[0.05, 'charge']], (t, s, A) => {
    K.dk(0.35);
    for (const k of [-1, 1])
      K.gl(
        'nube',
        A.x + k * mix(26, 74, (t * 2.4) % 1),
        A.y - 34,
        10 * (1 - ((t * 2.4) % 1)) * K.env(0.05, 1.3),
        0,
        'luz',
      );
    K.tint('A', 'rojo', 0.4, 0.15, 1.45);
    s.a.s *= 1 + 0.06 * Math.sin(t * 16) * K.env(0.1, 1.2);
    K.aura('oro', { t0: 0.3, t1: 1.45, n: 24, size: 11 });
    rise(2, 'rojo', 0.85, 1.52);
  }),
  yawn: ofPieces(1.9, 8070, [[0.05, 'doze']], (t, _s, A, D) => {
    K.dk(0.25);
    K.size('A', 1.08, 0.08, 0.6);
    const u = soft(span(t, 0.3, 1.05)),
      e = K.env(0.25, 1.5, 0.2, 0.2);
    K.gl(
      'burbuja',
      mix(A.mx, D.x, u),
      mix(A.my, D.y - 16, u) + Math.sin(t * 5) * 8,
      (12 + 13 * u) * e,
      0,
      'hada',
    );
    K.gl(
      'zeta',
      mix(A.mx, D.x, u),
      mix(A.my, D.y - 16, u) + Math.sin(t * 5) * 8,
      (5 + 5 * u) * e,
      0,
      'aural',
    );
    K.lean(1.1, 1.85, -0.22, 'D');
    K.icon('nube', 'luz', 1.2, 1.85, { r: 13, dx: 26, dy: -52, mode: 'float' });
  }),
  protect: {
    duration: 2.3,
    sounds: [[0.05, 'barrier']],
    draw(t, s, A, D, dir) {
      const up = span(t, 0.1, 0.42),
        down = span(t, 1.75, 2.1),
        hit = (t - 0.98) / 0.6,
        R = A.h * 0.68;
      dim(s, 0.38, 0.1, 0.42, 1.75, 2.1);
      if (up > 0 && down < 1)
        s.front.dome.push([
          A.x + 4 * dir,
          A.y + 4,
          R * (up < 1 ? out(up) * (1 + 0.16 * Math.sin(up * Math.PI)) : 1 + 0.12 * down),
          1 - down,
          hit > 0 && hit < 1 ? hit : -1,
          up,
          dir,
        ]);
      light(s, A.x, A.y, 140, '90,225,200', 0.75 * up * (1 - down));
      for (let i = 0; i < 16; i++) {
        const a = (t - i * 0.02) / 0.5;
        if (a > 0 && a < 1)
          s.front.spark.push([A.x + (rnd(i) - 0.5) * 150, A.y + 50 - a * 110, 2.6 * (1 - a), 'g']);
      }
      s.d.x = -dir * 10 * Math.sin(Math.PI * span(t, 0.5, 0.75));
      const b = span(t, 0.62, 0.98),
        X: Point = [D.mx, D.my + 8],
        Y: Point = [A.x + dir * R * 0.88, A.y - dir * R * 0.43];
      const at = (v: number): Point => [mix(X[0], Y[0], v * v), mix(X[1], Y[1], v * v)];
      if (t > 0.42 && b < 1) {
        const r = 15 * span(t, 0.42, 0.62);
        for (let i = 0; i < 6; i++)
          if (!i || b > 0) s.front.orb.push([...at(Math.max(0, b - i * 0.05)), r * (1 - i * 0.16)]);
        light(s, ...at(b), 80, '230,90,255', 0.8);
      }
      if (hit > 0 && hit < 1) {
        bang(s, 0.98, ...Y, {
          len: 0.6,
          star: 40,
          ring: 60,
          c: 'g',
          shake: 3.5,
          light: '190,255,240',
        });
        s.a.x = -dir * 5 * (1 - hit);
        sparks(s, 0.98, ...Y, {
          n: 24,
          R: 100,
          c: 'g',
          ang: dir > 0 ? -0.5 : 2.6,
          open: 2.7,
          life: 0.6,
        });
      }
    },
  },
  'perish-song:3': ofPieces(
    1.2,
    4650,
    [
      [0.05, 'curse'],
      [0.35, 'locked'],
    ],
    countdown(3),
  ),
  'perish-song:2': ofPieces(
    1.2,
    4787,
    [
      [0.05, 'curse'],
      [0.35, 'locked'],
    ],
    countdown(2),
  ),
  'perish-song:1': ofPieces(
    1.2,
    4924,
    [
      [0.05, 'curse'],
      [0.35, 'locked'],
    ],
    countdown(1),
  ),
  'perish-song:0': ofPieces(
    1.7,
    5061,
    [
      [0.05, 'curse'],
      [0.62, 'explosion'],
    ],
    countedOut(),
  ),
  // For who hears it alone, as the one that has been left the count by Baton Pass
  'perish-song:alone-3': ofPieces(
    1.2,
    4650,
    [
      [0.05, 'curse'],
      [0.35, 'locked'],
    ],
    countdown(3, ['A']),
  ),
  'perish-song:alone-2': ofPieces(
    1.2,
    4787,
    [
      [0.05, 'curse'],
      [0.35, 'locked'],
    ],
    countdown(2, ['A']),
  ),
  'perish-song:alone-1': ofPieces(
    1.2,
    4924,
    [
      [0.05, 'curse'],
      [0.35, 'locked'],
    ],
    countdown(1, ['A']),
  ),
  'perish-song:alone-0': ofPieces(
    1.7,
    5061,
    [
      [0.05, 'curse'],
      [0.62, 'explosion'],
    ],
    countedOut(['A']),
  ),
  'stockpile:1': ofPieces(
    1.35,
    5136,
    [
      [0.1, 'charge'],
      [0.42, 'holdBack'],
    ],
    stockpiled(1),
  ),
  'stockpile:2': ofPieces(
    1.35,
    5273,
    [
      [0.1, 'charge'],
      [0.42, 'holdBack'],
    ],
    stockpiled(2),
  ),
  'stockpile:3': ofPieces(
    1.35,
    5410,
    [
      [0.1, 'charge'],
      [0.42, 'holdBack'],
    ],
    stockpiled(3),
  ),
  'swallow:1': ofPieces(
    1.55,
    5896,
    [
      [0.05, 'typeNormal'],
      [0.62, 'healing'],
    ],
    swallowed(1),
  ),
  'swallow:2': ofPieces(
    1.55,
    6033,
    [
      [0.05, 'typeNormal'],
      [0.62, 'healing'],
    ],
    swallowed(2),
  ),
  'swallow:3': ofPieces(
    1.55,
    6170,
    [
      [0.05, 'typeNormal'],
      [0.62, 'healing'],
    ],
    swallowed(3),
  ),
};

export default MOVES;
