import { OwnMove } from '../frame';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';

type Point = [x: number, y: number];

export default {
  agility: ofPieces(1.6, 217, [[0.1, 'typePsychic']], (t, s, _A, _D, z) => {
    K.dk(0.25);
    const e = K.env(0.1, 1.3, 0.2, 0.3);
    s.a.x += Math.sin(t * 24) * 46 * e;
    for (const o of [0.03, 0.06, 0.09])
      s.ghost.push({
        x: Math.sin((t - o) * 24) * 46 * e,
        op: e * (0.5 - o * 4),
        tint: ['#ffaed6', 0.7],
      });
    K.winds('psi', {
      n: 5,
      t0: 0.3,
      t1: 1.3,
      w: 2,
      amp: 0,
      len: 0.24,
      y0: (130 * s.h) / 238,
      y1: (230 * s.h) / 238,
    });
    K.icon('flecha', 'psi', 0.9, 1.55, { w: 'A', q: z * 1.57, r: 15, dy: -80 });
  }),
  'ally-switch': ofPieces(1.7, 478, [[0.1, 'typePsychic']], (t, s, A, _D, z) => {
    K.dk(0.35);
    const u = soft(span(t, 0.3, 0.7)) * (1 - soft(span(t, 0.95, 1.35)));
    s.a.x -= z * 64 * u;
    s.a.op = 1 - 0.5 * K.env(0.3, 1.35);
    s.ghost.push({ x: z * 64 * u, y: 0, op: 0.7 * K.env(0.2, 1.45), tint: ['#f56cb0', 0.75] });
    for (const v of [-1, 1]) {
      const P: Point[] = [];
      for (let i = 0; i <= 10; i++) {
        const q = (i / 10) * Math.PI;
        P.push([A.x + Math.cos(q) * 60 * v, A.foot - 6 + v * Math.sin(q) * 14]);
      }
      K.ln(P, 3, 'psi', K.env(0.2, 1.45), v < 0);
    }
    K.rings('psi', { t0: 0.3, n: 2 });
  }),
  amnesia: ofPieces(1.9, 491, [[0.1, 'typePsychic']], () => {
    K.dk(0.3);
    K.icon('duda', 'psi', 0.15, 0.75, { w: 'A', r: 20, dy: -82, mode: 'shake' });
    K.orbit('duda', 'rosa', { n: 4, R: 62, r: 11, spd: 2.6, dy: -30, t0: 0.5, t1: 1.7 });
    K.lean(0.1, 0.8, 0.15);
    K.lean(0.8, 1.5, -0.15);
    K.clouds('hada', {
      w: [K.pos('A')[0], K.pos('A')[1] - 62],
      t0: 1,
      t1: 1.85,
      n: 5,
      r: 10,
      W: 60,
      H: 14,
    });
  }),
  'calm-mind': ofPieces(2, 690, [[0.1, 'typePsychic']], (t, _s, A) => {
    K.dk(0.5);
    for (let i = 0; i < 4; i++) {
      const a = (t - 0.15 - i * 0.35) / 1;
      if (a > 0 && a < 1) push2(A.x, A.foot - 6, 20 + 90 * a, 0.26, 1 - a);
    }
    K.gl('flor', A.x, A.y - 74, 14 * K.env(0.4, 1.9, 0.5, 0.3), 0, 'rosa');
    K.lz('A', 'psi', 120, K.env(0.1, 1.9, 0.5, 0.4) * 0.8);
    K.tint('A', 'psi', 0.3, 0.3, 1.8, 3);
    K.rise('bola', 'rosa', { n: 8, r: 4, t0: 0.3, sway: 2 });
    function push2(x: number, y: number, R: number, q: number, a: number): void {
      K.ln(
        Array.from({ length: 25 }, (_, k) => [
          x + Math.cos((k / 24) * TAU) * R,
          y + Math.sin((k / 24) * TAU) * R * q,
        ]),
        2.2,
        'psi',
        a,
        1,
      );
    }
  }),
  confusion: ofPieces(
    1.6,
    827,
    [
      [0.1, 'typePsychic'],
      [0.62, 'impact'],
    ],
    () => {
      K.dk(0.4);
      K.waves('psi', { t0: 0.12, n: 5, gap: 0.11, wob: 9 });
      K.tint('D', 'psi', 0.5, 0.5, 1.4);
      K.sway(0.55, 1.25, 7, 24, 'D');
      K.hit(0.62, 'psi', { n: 0, star: 0, ring: 60, push: 5, sp: 10 });
      K.orbit('espiral', 'psi', { w: 'D', n: 2, R: 40, r: 9, dy: -46, sq: 0.3, t0: 0.8, t1: 1.55 });
    },
  ),
  'cosmic-power': ofPieces(2.2, 1057, [[0.1, 'typePsychic']], (t, s) => {
    K.dk(0.85);
    for (let i = 0; i < 46; i++) {
      const e = K.env(0.1, 2.1, 0.3, 0.3);
      K.gl(
        'brillo',
        rnd(i) * s.w,
        (rnd(i + 50) * 230 * s.h) / 238,
        (2 + 4 * rnd(i + 9)) * e * (0.6 + 0.4 * Math.sin(t * 7 + i * 2)),
        0,
        i % 3 ? 'luz' : 'rosa',
        1,
        1,
      );
    }
    K.gather('rosa', 0.3, 1.3, { R: 150, n: 30, k: 'brillo', r: 6 });
    K.orbit('bola', 'aural', { n: 3, R: 74, r: 9, spd: 3.4, t0: 0.5, t1: 2 });
    K.aura('rosa', { t0: 0.9, t1: 2.1, n: 26 });
  }),
  'dream-eater': ofPieces(
    2.2,
    1163,
    [
      [0.1, 'typePsychic'],
      [1.05, 'bite'],
      [1.6, 'healing'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.75);
      K.wash('sombra', 0.2, 0.1, 2.1);
      const e = K.env(0.15, 1.1, 0.3, 0.2);
      K.gl('nube', D.x + 6, D.y - 58, 28 * e, 0, 'hada');
      K.gl('luna', D.x + 6, D.y - 58, 11 * e, 0, 'oro');
      K.jaws('sombra', 0.55, 1.05, { r: 38, w: [D.x + 6, D.y - 58] });
      K.hit(1.05, 'sombra', { w: [D.x, D.y - 50], R: 80, n: 14, star: 34 });
      K.blink(1.05, 1.6, 7);
      K.drain('hada', { from: [D.x, D.y - 56], n: 14, t0: 1.1, t1: 1.45, r: 8 });
      K.heal(1.6, 2.15);
    },
  ),
  extrasensory: ofPieces(
    1.8,
    1331,
    [
      [0.1, 'typePsychic'],
      [0.85, 'impact'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.6);
      K.icon('ojo', 'oro', 0.08, 0.7, { w: 'A', r: 20, dy: -80 });
      for (let i = 0; i < 14; i++) {
        const q = (i / 14) * TAU,
          u = out(span(t, 0.5, 0.85)),
          e = 1 - span(t, 1.3, 1.6);
        K.ln(
          [
            [D.x + Math.cos(q) * 30, D.y + Math.sin(q) * 26],
            [D.x + Math.cos(q) * (30 + 110 * u), D.y + Math.sin(q) * (26 + 80 * u)],
          ],
          4 * e * (i % 2 ? 1 : 0.6),
          i % 2 ? 'oro' : 'psi',
          u ? 1 : 0,
          i % 2,
        );
      }
      K.tint('D', 'oscuro', 0.7, 0.5, 1.5);
      K.hit(0.85, 'psi', { n: 0, star: 40, ring: 100, sp: 24, flash: 0.3 });
      K.sway(0.6, 1.4, 4, 50, 'D');
    },
  ),
  'future-sight': ofPieces(
    2.3,
    1468,
    [
      [0.1, 'typePsychic'],
      [0.9, 'curse'],
    ],
    (t, s, _A, D) => {
      K.dk(0.75);
      K.icon('ojo', 'psi', 0.1, 1.4, { w: 'A', r: 24, dy: -84 });
      const e = K.env(0.4, 2.2, 0.4, 0.3),
        X = s.w / 2,
        Y = (74 * s.h) / 238;
      for (let i = 0; i < 12; i++) {
        const q = (i / 12) * TAU + t * 0.6;
        K.gl(
          i % 3 ? 'gema' : 'reloj',
          X + Math.cos(q) * 88,
          Y + Math.sin(q) * 44,
          (i % 3 ? 6 : 11) * e,
          i % 3 ? q : 0,
          i % 3 ? 'rosa' : 'psi',
        );
      }
      const a = t * 5;
      K.ln(
        [
          [X, Y],
          [X + Math.cos(a) * 54, Y + Math.sin(a) * 28],
        ],
        4,
        'luz',
        e,
      );
      K.ln(
        [
          [X, Y],
          [X + Math.cos(a / 6) * 34, Y + Math.sin(a / 6) * 18],
        ],
        4,
        'luz',
        e,
      );
      for (let i = 0; i < 3; i++) {
        const u = (t - 1.35 - i * 0.12) / 0.45;
        if (u > 0 && u < 1)
          K.ln(
            [
              [D.x + (i - 1) * 40, -20 + u * 70],
              [D.x + (i - 1) * 40, -60 + u * 70],
            ],
            5,
            'psi',
            1 - u,
          );
      }
    },
  ),
  gravity: ofPieces(
    2.1,
    1450,
    [
      [0.1, 'typePsychic'],
      [0.7, 'quake'],
    ],
    (t, s) => {
      K.dk(0.6);
      for (let i = 0; i < 4; i++) {
        const u = (t * 1.1 + i / 4) % 1;
        K.ln(
          Array.from({ length: 27 }, (_, k) => [
            ((k * 20 - 4) * s.w) / 512,
            -20 + u * (s.h + 12) + 12 * Math.sin((k / 26) * Math.PI),
          ]),
          3.4,
          'veneno',
          K.env(0.1, 2) * Math.sin(Math.PI * u),
          1,
        );
      }
      for (const w of ['A', 'D'] as const) {
        const [x, y] = K.foot(w);
        for (let i = 0; i < 5; i++) {
          const u = (t * 2 + i / 5) % 1;
          K.gl(
            'flecha',
            x + (i - 2) * 24,
            y - 120 + u * 100,
            8 * K.env(0.3, 1.9),
            Math.PI,
            'veneno',
            1 - u,
          );
        }
      }
      s.a.y += 7 * K.env(0.5, 1.9);
      s.d.y += 7 * K.env(0.5, 1.9);
      s.a.s *= 1 - 0.05 * K.env(0.5, 1.9);
      s.d.s *= 1 - 0.05 * K.env(0.5, 1.9);
      K.quake(0.5, 1.6, 2.4);
      K.cracks('veneno', 0.7, 2, { w: 'A' });
      K.cracks('veneno', 0.7, 2);
    },
  ),
  'guard-swap': ofPieces(1.9, 1680, [[0.1, 'typePsychic']], (t, _s, A, D) => {
    K.dk(0.4);
    K.icon('escudo', 'aural', 0.1, 0.55, { w: 'A', r: 22 });
    K.icon('escudo', 'cura', 0.1, 0.55, { r: 22 });
    for (const [a, b, c, v] of [
      [A, D, 'aural', -1],
      [D, A, 'cura', 1],
    ] as const) {
      const u = soft(span(t, 0.5, 1.15));
      if (u > 0 && u < 1) {
        const X = mix(a.x, b.x, u),
          Y = mix(a.y, b.y, u) + v * Math.sin(u * Math.PI) * 60;
        for (let i = 1; i < 6; i++) {
          const w = Math.max(0, u - i * 0.03);
          K.F(
            mix(a.x, b.x, w),
            mix(a.y, b.y, w) + v * Math.sin(w * Math.PI) * 60,
            10 - i,
            i / 7,
            c,
          );
        }
        K.gl('escudo', X, Y, 17, 0, c);
      }
    }
    K.rings('cura', { w: 'A', t0: 1.15, n: 2 });
    K.rings('aural', { w: 'D', t0: 1.15, n: 2 });
  }),
  'heal-pulse': ofPieces(
    1.9,
    1817,
    [
      [0.1, 'typePsychic'],
      [0.8, 'volley'],
      [0.85, 'healing'],
      [0.98, 'volley'],
      [1.16, 'volley'],
    ],
    () => {
      K.dk(0.2);
      K.waves('cura', { t0: 0.15, n: 5, gap: 0.16, len: 0.6 });
      K.shots('corazon', 'hada', {
        n: 3,
        t0: 0.2,
        gap: 0.18,
        fl: 0.6,
        r: 11,
        arc: 40,
        spr: 20,
        face: 0,
        pop: 0,
        e: soft,
      });
      K.heal(0.85, 1.85, 'D');
      K.rings('cura', { w: 'D', t0: 0.8, n: 3 });
    },
  ),
  'healing-wish': ofPieces(2.3, 2016, [[0.05, 'typePsychic']], (t, s, A) => {
    K.dk(0.65);
    const u = soft(span(t, 0.3, 1.2));
    K.gather('luz', 0.05, 0.6, { R: 80 });
    if (t < 1.25) K.gl('estrella', A.x, mix(A.y, 6, u), 20 * span(t, 0.1, 0.35), t * 3, 'oro');
    s.a.op = 1 - 0.8 * K.env(0.6, 1.9, 0.5, 0.3);
    for (let i = 0; i < 26; i++) {
      const v = (t - 1.2 - rnd(i) * 0.5) / 0.55;
      if (v > 0 && v < 1)
        K.gl(
          'brillo',
          A.x + (rnd(i + 4) - 0.5) * 140,
          v * ((220 * s.h) / 238),
          7 * Math.sin(Math.PI * v),
          t * 4,
          i % 2 ? 'oro' : 'cura',
        );
    }
    K.flash(1.2, 0.4);
    K.rings('oro', { w: [A.x, 20], t0: 1.18, n: 2, R1: 120 });
  }),
  hypnosis: ofPieces(2, 2029, [[0.1, 'typePsychic']], (t, _s, A, D) => {
    K.dk(0.55);
    for (let i = 0; i < 6; i++) {
      const a = (t - 0.12 - i * 0.15) / 0.75;
      if (a > 0 && a < 1)
        K.ln(
          Array.from({ length: 21 }, (_, k) => [
            mix(A.mx, D.x, a) + Math.cos((k / 20) * TAU) * mix(6, 46, a),
            mix(A.my, D.y, a) + Math.sin((k / 20) * TAU) * mix(6, 46, a),
          ]),
          3.4,
          i % 2 ? 'psi' : 'oro',
          1 - a * 0.4,
        );
    }
    K.icon('espiral', 'psi', 0.9, 1.9, { r: 30, spin: 5 });
    K.icon('zeta', 'aural', 1.3, 1.95, { r: 11, dx: 32, dy: -50, mode: 'float' });
    K.lean(1, 1.95, -0.2, 'D');
  }),
  imprison: ofPieces(1.9, 2166, [[0.05, 'typePsychic']], (t, _s, _A, D) => {
    K.dk(0.55);
    const e = K.env(0.4, 1.8, 0.2, 0.25);
    for (let i = 0; i < 5; i++) {
      const x = D.x + (i - 2) * 22,
        u = out(span(t, 0.3 + i * 0.06, 0.55 + i * 0.06));
      if (u)
        K.ln(
          [
            [x, D.foot - D.h * 1.15],
            [x, D.foot - D.h * 1.15 + D.h * 1.15 * u],
          ],
          4 * e,
          'psi',
          1,
          i % 2,
        );
    }
    K.icon('candado', 'oro', 0.75, 1.8, { r: 18 });
    K.hit(0.75, 'psi', { n: 0, star: 0, ring: 70, push: 0, sp: 10 });
    K.waves('psi', { t0: 0.05, n: 2, gap: 0.15 });
  }),
  kinesis: ofPieces(1.6, 2272, [[0.1, 'typePsychic']], (t, _s, A, D) => {
    K.dk(0.4);
    for (let i = 0; i < 4; i++) {
      const u = soft(span(t, 0.1 + i * 0.05, 0.45 + i * 0.05)),
        X = mix(A.mx, D.x + (i - 1.5) * 34, u),
        Y = mix(A.my, D.y - 40, u) + Math.sin(t * 9 + i) * 6;
      const e = K.env(0.05, 1.45);
      K.ln(
        [
          [X, Y - 15],
          [X + Math.sin(t * 7 + i) * 9, Y + 6],
        ],
        3.6 * e,
        'metal',
      );
      K.gl('bola', X, Y - 18, 7 * e, 0, 'metal');
    }
    K.tint('D', 'oscuro', 0.4, 0.5, 1.4);
    K.sparks(0.6, D.x, D.y - 40, { n: 12, R: 50, c: 'psi' });
    K.lean(0.6, 1.4, 0.16, 'D');
  }),
  'light-screen': ofPieces(1.8, 2564, [[0.1, 'typePsychic']], (t, _s, A, _D, z) => {
    K.dk(0.35);
    const u = out(span(t, 0.1, 0.45)),
      e = 1 - span(t, 1.5, 1.75),
      x = A.x + z * 62;
    for (let i = 0; i < 9; i++)
      K.ln(
        [
          [x + i * 4 * z - 14 * z, A.foot - 4 - i * 1.5],
          [x + i * 4 * z - 14 * z, A.foot - 4 - 128 * u - i * 1.5],
        ],
        4.4 * e,
        i % 2 ? 'oro' : 'luz',
        0.35 + 0.3 * Math.sin(t * 6 + i),
        i < 3,
      );
    for (const v of [0, 0.35]) {
      const w = (t - 0.5 - v) / 0.45;
      if (w > 0 && w < 1)
        K.ln(
          [
            [x - 20 * z, A.foot - 128 * w - 4],
            [x + 24 * z, A.foot - 128 * w - 18],
          ],
          5,
          'luz',
          1 - w,
        );
    }
    K.lz([x, A.y], 'oro', 120, u * e);
  }),
  'mirror-coat': ofPieces(
    1.9,
    2670,
    [
      [0.08, 'barrier'],
      [0.3, 'typePsychic'],
      [0.35, 'impact'],
      [1.22, 'impact'],
    ],
    () => {
      K.dk(0.45);
      K.wall('metal', 0.08, 1.1, { k: 'gema', rows: 2, r: 20 });
      K.beam('rosa', 0.3, 0.55, { w: 0 });
      K.hit(0.35, 'rosa', { w: 'A', n: 0, star: 30, ring: 50, shake: 2 });
      K.tint('A', 'metal', 0.8, 0.1, 1.1, 4);
      K.beam('luz', 0.68, 1.25, { w: 11, over: 20 });
      K.beam('rosa', 0.7, 1.22, { w: 5, tw: 13, wave: 8 });
      K.hit(1.22, 'rosa', { R: 110, n: 20, star: 60, ring: 90, flash: 0.3 });
    },
  ),
  'power-swap': ofPieces(1.9, 2776, [[0.1, 'typePsychic']], (t, _s, A, D) => {
    K.dk(0.4);
    K.icon('puno', 'rojo', 0.1, 0.55, { w: 'A', r: 22 });
    K.icon('puno', 'oro', 0.1, 0.55, { r: 22 });
    for (const [a, b, c, v] of [
      [A, D, 'rojo', -1],
      [D, A, 'oro', 1],
    ] as const) {
      const u = soft(span(t, 0.5, 1.15));
      if (u > 0 && u < 1) {
        const f = (w: number): Point => [
          mix(a.x, b.x, w),
          mix(a.y, b.y, w) + v * Math.sin(w * Math.PI) * 60 + Math.sin(w * 18) * 6,
        ];
        K.ln(
          [0, 0.03, 0.06, 0.09, 0.12].map((o) => f(Math.max(0, u - o))),
          6,
          c,
        );
        K.gl('puno', ...f(u), 16, u * 7, c);
      }
    }
    K.aura('oro', { w: 'A', t0: 1.1, t1: 1.85, n: 18 });
    K.aura('rojo', { w: 'D', t0: 1.1, t1: 1.85, n: 18 });
  }),
  psybeam: ofPieces(
    1.7,
    2820,
    [
      [0.35, 'typePsychic'],
      [0.55, 'impact'],
    ],
    () => {
      K.dk(0.5);
      K.gather('psi', 0.05, 0.35, { w: 'M', R: 40 });
      K.beam('psi', 0.35, 1.1, { w: 6, tw: 15, k: 'aural', wave: 7 });
      K.waves('rosa', { t0: 0.4, n: 6, gap: 0.1, len: 0.4, r0: 6, r1: 20 });
      K.orbit('estrella', 'oro', { w: 'D', n: 3, R: 40, r: 7, dy: -46, t0: 1, t1: 1.65 });
    },
  ),
  psychic: ofPieces(
    2.1,
    2957,
    [
      [0.1, 'typePsychic'],
      [1.5, 'explosion'],
    ],
    (t, s, _A, D) => {
      K.dk(0.7);
      s.wobble = 3 * K.env(0.4, 1.6, 0.2, 0.3);
      K.wash('psi', 0.12, 0.3, 1.7);
      K.icon('ojo', 'psi', 0.05, 0.5, { w: 'A', r: 17, dy: -80 });
      const e = K.env(0.4, 1.5, 0.25, 0.15);
      s.d.y -= 46 * e;
      s.d.rot = Math.sin(t * 13) * 0.35 * e;
      s.d.s *= 1 - 0.14 * Math.abs(Math.sin(t * 9)) * e;
      K.tint('D', 'psi', 0.6, 0.4, 1.6);
      for (let i = 0; i < 4; i++) {
        const a = (t * 1.6 + i / 4) % 1;
        s.front.ring.push([D.x + s.d.x, D.y + s.d.y, 90 * (1 - a) + 14, 0.8, a * e, 'psi']);
      }
      K.hit(1.5, 'psi', {
        w: 'D',
        R: 130,
        n: 30,
        star: 60,
        ring: 120,
        flash: 0.4,
        shake: 8,
        push: 14,
      });
    },
  ),
  'psycho-cut': ofPieces(
    1.6,
    3187,
    [
      [0.1, 'typePsychic'],
      [0.5, 'cut'],
      [0.62, 'cut'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.45);
      K.lean(0.05, 0.4, 0.4);
      for (const [T, v] of [
        [0.2, -1],
        [0.32, 1],
      ]) {
        const u = span(t, T, T + 0.32);
        if (u > 0 && u < 1)
          for (let k = 0; k < 3; k++) {
            const w = Math.max(0, u - k * 0.06);
            K.gl(
              'zarpa',
              mix(A.mx, D.x, w),
              mix(A.my, D.y, w) + v * Math.sin(w * Math.PI) * 26,
              28 - k * 5,
              z > 0 ? -0.7 * v : Math.PI + 0.7 * v,
              k ? 'rosa' : 'psi',
              1 - k * 0.34,
            );
          }
        K.cuts('psi', { t0: T + 0.3, q: 0.8 * v + (v < 0 ? 3.1 : 0), L: 70, w: 15, c: 4 });
      }
      K.hit(0.62, 'psi', { n: 0, star: 40, ring: 60, sp: 20 });
    },
  ),
  psyshock: ofPieces(
    1.8,
    3262,
    [
      [0.1, 'typePsychic'],
      [1.2, 'impact'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.55);
      K.orbit('gema', 'rosa', {
        w: 'D',
        n: 9,
        R: 96,
        sq: 0.7,
        spd: 3,
        r: 10,
        t0: 0.15,
        t1: 0.75,
        spin: 4,
      });
      for (let i = 0; i < 9; i++) {
        const q = (i / 9) * TAU + 0.75 * 3,
          u = inn(span(t, 0.72 + i * 0.035, 0.86 + i * 0.035));
        if (t > 0.72 && u < 1)
          K.gl(
            'gema',
            D.x + Math.cos(q) * 96 * (1 - u),
            D.y + Math.sin(q) * 67 * (1 - u),
            12,
            q,
            'rosa',
          );
        if (t > 0.86 + i * 0.035 && t < 1.1 + i * 0.035)
          s1(D.x + Math.cos(q) * 20, D.y + Math.sin(q) * 20, 0.86 + i * 0.035, i);
      }
      K.blink(0.86, 1.4, 6);
      K.hit(1.2, 'psi', { star: 50, R: 100, n: 18, shake: 6 });
      function s1(x: number, y: number, T: number, i: number): void {
        K.sparks(T, x, y, { n: 6, R: 40, c: 'psi', seed: i * 7 });
      }
    },
  ),
  psystrike: ofPieces(
    2.3,
    3430,
    [
      [0.05, 'typePsychic'],
      [1.1, 'explosion'],
    ],
    (t, s, _A, D) => {
      K.dk(0.8);
      K.aura('rosa', { t0: 0.05, t1: 0.9, n: 34, size: 14 });
      for (let i = 0; i < 16; i++) {
        const q = (i / 16) * TAU,
          u = inn(span(t, 0.85, 1.1)),
          g = span(t, 0.3 + i * 0.03, 0.5 + i * 0.03);
        if (t < 1.12)
          K.ln(
            [
              [D.x + Math.cos(q) * mix(170, 34, u), D.y + Math.sin(q) * mix(120, 28, u)],
              [D.x + Math.cos(q) * mix(136, 6, u), D.y + Math.sin(q) * mix(94, 5, u)],
            ],
            5 * g,
            i % 2 ? 'psi' : 'aural',
          );
      }
      s.wobble = 3 * K.env(0.9, 1.7, 0.1, 0.3);
      K.hit(1.1, 'psi', {
        len: 0.55,
        R: 160,
        n: 40,
        size: 16,
        star: 84,
        ring: 150,
        flash: 0.7,
        shake: 11,
        push: 18,
      });
      K.rings('rosa', { w: 'D', t0: 1.15, n: 4, gap: 0.1, R1: 150 });
    },
  ),
  reflect: ofPieces(1.8, 3505, [[0.08, 'barrier']], (t, _s, A, _D, z) => {
    K.dk(0.35);
    K.wall('psi', 0.08, 1.75, { k: 'carta', rows: 2, r: 19, d: 60 });
    const w = (t - 0.7) / 0.4;
    if (w > 0 && w < 1)
      K.ln(
        [
          [A.x + z * 30, A.foot - 130 * w],
          [A.x + z * 90, A.foot - 130 * w - 26],
        ],
        6,
        'luz',
        1 - w,
      );
    K.icon('brillo', 'luz', 0.6, 1.1, { w: 'A', dx: z * 74, dy: -46, r: 15 });
  }),
  rest: ofPieces(
    2.2,
    3549,
    [
      [0.1, 'typePsychic'],
      [0.9, 'healing'],
    ],
    (t, s, A, _D, z) => {
      K.dk(0.6);
      const e = K.env(0.2, 2, 0.4, 0.25);
      s.a.rot = -z * 0.3 * e;
      s.a.y += 9 * e;
      for (let i = 0; i < 3; i++) {
        const u = (t - 0.4 - i * 0.4) / 1;
        if (u > 0 && u < 1)
          K.gl(
            'zeta',
            A.x + 34 + u * 34,
            A.y - 50 - u * 66,
            8 + 9 * u,
            0.2 * Math.sin(t * 3 + i),
            'aural',
            1 - u * 0.7,
          );
      }
      K.clouds('hada', { w: [A.x, A.foot - 6], t0: 0.2, t1: 2.1, n: 8, W: 150, H: 8, r: 14 });
      K.heal(0.9, 2.1);
    },
  ),
  'role-play': ofPieces(1.9, 3841, [[0.1, 'typePsychic']], (t, _s, A, D) => {
    K.dk(0.4);
    K.icon('mascara', 'psi', 0.1, 0.7, { r: 22 });
    const u = soft(span(t, 0.55, 1.05));
    if (u > 0 && u < 1)
      K.gl(
        'mascara',
        mix(D.x, A.x, u),
        mix(D.y, A.y, u) - Math.sin(u * Math.PI) * 70,
        20,
        u * TAU,
        'psi',
      );
    K.icon('mascara', 'rosa', 1.05, 1.8, { w: 'A', r: 30 });
    K.tint('A', 'psi', 0.5, 1.05, 1.8);
    K.flash(1.05, 0.3);
  }),
  'stored-power': ofPieces(
    1.8,
    4071,
    [
      [0.1, 'typePsychic'],
      [0.88, 'volley'],
      [1.03, 'volley'],
      [1.13, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.5);
      for (let i = 0; i < 6; i++) {
        const g = span(t, 0.06 + i * 0.07, 0.18 + i * 0.07),
          u = inn(span(t, 0.6 + i * 0.05, 0.88 + i * 0.05)),
          q = -Math.PI + (i / 5) * Math.PI,
          X = A.x + Math.cos(q) * 70,
          Y = A.y - 20 + Math.sin(q) * 56;
        if (u < 1) {
          for (let k = 1; k < 5; k++)
            if (u > 0)
              K.F(
                mix(X, D.x, Math.max(0, u - k * 0.06)),
                mix(Y, D.y, Math.max(0, u - k * 0.06)),
                11 - k * 2,
                k / 6,
                'psi',
              );
          K.gl(
            'gema',
            mix(X, D.x, u),
            mix(Y, D.y, u),
            13 * g,
            0,
            (['rojo', 'oro', 'cura', 'aural', 'veneno', 'psi'] as const)[i],
          );
        }
        K.hit(0.88 + i * 0.05, 'psi', { n: 3, star: 26, ring: 40, sp: 6, push: 5, len: 0.25 });
      }
    },
  ),
  teleport: ofPieces(1.7, 4084, [[0.1, 'typePsychic']], (t, s, A) => {
    K.dk(0.4);
    const u = span(t, 0.3, 0.55),
      v = span(t, 1.15, 1.4);
    s.a.op = 1 - u * (1 - v);
    for (let i = 0; i < 9; i++) {
      const e =
        Math.sin(Math.PI * span(t, 0.2 + i * 0.015, 0.65 + i * 0.015)) +
        Math.sin(Math.PI * span(t, 1.05 + i * 0.015, 1.5 + i * 0.015));
      if (e > 0.02)
        K.ln(
          [
            [A.x - 60 * e, A.foot - 8 - i * 14],
            [A.x + 60 * e, A.foot - 8 - i * 14],
          ],
          4 * e,
          i % 2 ? 'psi' : 'aural',
        );
    }
    K.rings('psi', { t0: 0.5, n: 1, R0: 90, R1: 6, len: 0.3 });
    K.icon('brillo', 'luz', 0.55, 0.95, { w: 'A', r: 16 });
  }),
  'wonder-room': ofPieces(2.2, 4314, [[0.1, 'typePsychic']], (t, s) => {
    K.dk(0.5);
    K.wash('rosa', 0.16, 0.3, 2.1);
    s.wobble = 1.6 * K.env(0.4, 2);
    const e = K.env(0.1, 2.1, 0.5, 0.3);
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 5; j++)
        if ((i + j) % 2 === 0)
          K.gl(
            'carta',
            (i * s.w) / 8,
            ((j * 58 + 6) * s.h) / 238,
            25 * e * (0.7 + 0.3 * Math.sin(t * 5 + i + j)),
            (Math.PI / 4) * soft(span(t, 0.5, 1.1)) * 2,
            (i + j) % 4 ? 'rosa' : 'psi',
            0.3,
            1,
          );
    for (const w of ['A', 'D'] as const) {
      K.icon('escudo', 'aural', 0.7, 1.9, { w, dx: Math.cos(t * 5) * 30, dy: -56, r: 12 });
      K.icon('brillo', 'oro', 0.7, 1.9, { w, dx: -Math.cos(t * 5) * 30, dy: -56, r: 12 });
    }
  }),
  'zen-headbutt': ofPieces(
    1.7,
    4482,
    [
      [0.05, 'typePsychic'],
      [0.62, 'punch'],
    ],
    () => {
      K.dk(0.45);
      K.aura('psi', { t0: 0.05, t1: 0.7, n: 26 });
      K.icon('ojo', 'psi', 0.05, 0.4, { w: 'A', r: 14, dy: -76 });
      K.run(0.36, 0.6, 1.1, 1.45, { e: inn, back: 12, gap: 52 });
      K.lean(0.5, 0.8, 0.5);
      K.strike('cabeza', 'psi', 0.46, 0.62, { r: 26, dist: 60, tail: 1 });
      K.hit(0.62, 'psi', { R: 100, n: 22, star: 60, ring: 90, flash: 0.3, shake: 7 });
      K.rings('rosa', { w: 'D', t0: 0.66, n: 2, R1: 100 });
    },
  ),
  'future-sight:hit': ofPieces(
    2,
    4668,
    [
      [0.1, 'typePsychic'],
      [0.55, 'volley'],
      [0.72, 'volley'],
      [0.88, 'volley'],
      [1.04, 'explosion'],
    ],
    (t, s, _A, D) => {
      K.dk(0.75);
      const e = K.env(0.05, 1.6, 0.25, 0.25);
      K.gl('ojo', D.x, 32, 44 * e, 0, 'psi', 1, 1);
      for (let i = 0; i < 7; i++) {
        const T = 0.4 + i * 0.08,
          u = span(t, T, T + 0.16),
          x = D.x + (i - 3) * 22;
        if (u > 0 && u < 1)
          K.ln(
            [
              [x, 30],
              [x, mix(30, D.foot, u)],
            ],
            8,
            i % 2 ? 'psi' : 'rosa',
          );
        if (u >= 1)
          K.sparks(T + 0.16, x, D.foot - 8, {
            n: 7,
            R: 50,
            c: 'psi',
            ang: -1.57,
            open: 2.4,
            seed: i * 5,
          });
      }
      K.blink(0.5, 1.2, 6);
      K.hit(1.04, 'psi', {
        len: 0.5,
        R: 130,
        n: 32,
        size: 15,
        star: 70,
        ring: 130,
        flash: 0.5,
        shake: 9,
      });
    },
  ),
} as Record<string, OwnMove>;
