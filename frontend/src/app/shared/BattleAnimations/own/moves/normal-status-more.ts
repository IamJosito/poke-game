import type { OwnMove } from '../frame';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';
import { part } from './turns';

type Point = [x: number, y: number];

export default {
  assist: ofPieces(1.8, 4570, [[0.1, 'typeNormal']], (t, s, A, D) => {
    K.dk(0.25);
    for (let i = 0; i < 4; i++) {
      const u = out(span(t, 0.1 + i * 0.07, 0.4 + i * 0.07)),
        k = inn(span(t, 0.55 + i * 0.03, 0.8 + i * 0.03));
      s.ghost.push({
        x: (i - 1.5) * 70 * u + (D.x - A.x) * k,
        y: -20 - 30 * (i % 2) + (D.foot - A.foot) * k,
        s: 0.55,
        op: 0.6 * K.env(0.1 + i * 0.07, 0.92, 0.1, 0.05),
        tint: [(['#ffb0d0', '#a0e0ff', '#fff0a0', '#b0ffb8'] as const)[i], 0.7],
      });
    }
    K.hit(0.88, 'luz', { star: 60, n: 8, ring: 90, shake: 6 });
  }),
  attract: ofPieces(1.8, 2957, [[0.1, 'typeNormal']], (t, _s, A, D, z) => {
    K.dk(0.2);
    K.icon('brillo', 'rosa', 0.05, 0.4, { w: 'A', r: 14, dx: z * 22, dy: -56 });
    for (let i = 0; i < 6; i++) {
      const u = span(t, 0.2 + i * 0.07, 0.75 + i * 0.07);
      if (u > 0 && u < 1) {
        const q = (i / 6) * TAU + u * 3;
        K.gl(
          'corazon',
          mix(A.x, D.x, u) + Math.cos(q) * 30,
          mix(A.y - 20, D.y, u) + Math.sin(q) * 30,
          13,
          0,
          i % 2 ? 'hada' : 'rojo',
        );
      }
    }
    K.orbit('corazon', 'hada', {
      w: 'D',
      n: 6,
      R: 52,
      r: 11,
      t0: 0.85,
      t1: 1.72,
      close: 1,
      sq: 0.6,
    });
    K.tint('D', 'hada', 0.4, 0.85, 1.7);
  }),
  bestow: ofPieces(1.7, 7036, [[0.1, 'typeNormal']], (t, _s, A, D, z) => {
    K.dk(0.1);
    const u = span(t, 0.3, 0.85),
      x = mix(A.x + z * 30, D.x, soft(u)),
      q = mix(A.y, D.y - 10, soft(u)) - Math.sin(u * Math.PI) * 50,
      w = K.env(0.05, 1.4);
    K.ln(
      [
        [x - 11, q],
        [x + 11, q],
      ],
      22 * w,
      'hada',
    );
    K.ln(
      [
        [x, q - 12],
        [x, q + 12],
      ],
      5 * w,
      'oro',
    );
    for (const k of [-1, 1]) K.gl('petalo', x + k * 6, q - 17, 7 * w, k * 0.9, 'oro');
    K.icon('corazon', 'hada', 0.95, 1.6, { r: 14, dy: -60, mode: 'beat' });
    K.lean(0.1, 0.4, 0.2);
  }),
  camouflage: ofPieces(1.7, 5105, [[0.1, 'typeNormal']], (t, s, A) => {
    K.dk(0.15);
    const q = K.env(0.2, 1.5, 0.4, 0.3);
    s.a.op = 1 - 0.72 * q;
    K.tint('A', 'planta', 0.7, 0.2, 1.5);
    for (let i = 0; i < 8; i++)
      K.gl(
        'hoja',
        A.x + (i - 3.5) * 17,
        A.foot - 4 - (i % 3) * 10,
        16 * q,
        (i - 3.5) * 0.2,
        'planta',
      );
    K.ln(
      [
        [A.x - 60, A.foot - 110 * span(t, 0.2, 0.8)],
        [A.x + 60, A.foot - 110 * span(t, 0.2, 0.8)],
      ],
      4 * K.env(0.2, 0.85, 0.05, 0.1),
      'cura',
    );
  }),
  captivate: ofPieces(
    1.7,
    6307,
    [
      [0.1, 'typeNormal'],
      [0.95, 'statFallLow'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.2);
      s.a.rot = Math.sin(t * 6) * 0.14 * K.env(0.05, 1.2);
      K.icon('brillo', 'luz', 0.1, 0.5, { w: 'A', r: 13, dx: z * 24, dy: -56 });
      const u = span(t, 0.3, 0.75);
      if (u > 0 && t < 0.8)
        K.gl('corazon', mix(A.mx, D.x, u), mix(A.my, D.y, u), 14 + 16 * u, 0, 'rosa');
      K.hit(0.78, 'rosa', { star: 0, n: 0, ring: 90, sp: 12, shake: 0 });
      K.orbit('corazon', 'rosa', {
        w: 'D',
        n: 3,
        R: 42,
        r: 9,
        dy: -54,
        sq: 0.3,
        t0: 0.8,
        t1: 1.62,
      });
      X.down(2, 'rosa', 0.95, 1.62);
    },
  ),
  celebrate: ofPieces(2, 8362, [[0.1, 'typeNormal']], (t, _s, A) => {
    K.dk(0.05);
    for (let i = 0; i < 44; i++) {
      const u = (t - rnd(i) * 0.5) / 1.3;
      if (u > 0 && u < 1)
        K.gl(
          (['hexa', 'estrella', 'gema'] as const)[i % 3],
          A.x + (rnd(i + 3) - 0.5) * 330 * out(u),
          A.y - 40 - 150 * Math.sin(Math.min(1, u * 1.3) * Math.PI * 0.6) + 130 * u * u,
          6,
          u * 9 + i,
          (['rojo', 'oro', 'aural', 'cura', 'rosa'] as const)[i % 5],
          1 - span(u, 0.8, 1),
        );
    }
    K.hop(0.1, 0.36, 20);
    K.hop(0.45, 0.7, 20);
    K.hop(0.8, 1.05, 20);
    K.shots('nota', 'rosa', {
      w: [A.x, A.y - 40],
      to: [A.x, A.y - 110],
      n: 4,
      t0: 0.3,
      gap: 0.25,
      fl: 0.5,
      spr: 100,
      r: 11,
      face: 0,
      pop: 0,
    });
  }),
  confide: ofPieces(
    1.6,
    8026,
    [
      [0.1, 'typeNormal'],
      [0.95, 'statFall'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.3);
      X.R(0.4, { gap: 50, stay: 0.75, back: 0, arc: 0 });
      K.clouds('luz', { w: [D.x, D.y - 70], t0: 0.4, t1: 1.3, n: 5, W: 60, H: 14, r: 11 });
      for (let i = 0; i < 3; i++)
        K.gl('bola', D.x - 14 + i * 14, D.y - 70, 4 * K.env(0.5 + i * 0.12, 1.3), 0, 'oscuro');
      K.icon('aviso', 'aural', 0.85, 1.3, { r: 11, dx: 34, dy: -50 });
      X.down(1, 'rosa', 0.95, 1.55);
    },
  ),
  'court-change': ofPieces(1.8, 9825, [[0.1, 'typeNormal']], (t) => {
    K.dk(0.25);
    for (const [P, Q, k, c1] of [
      [K.foot('A'), K.foot('D'), -1, 'aural'],
      [K.foot('D'), K.foot('A'), 1, 'oro'],
    ] as const) {
      const u = soft(span(t, 0.25, 1.05));
      for (let i = 0; i < 4; i++)
        K.gl(
          (['pua', 'cristal', 'escudo', 'gema'] as const)[i],
          mix(P[0], Q[0], u) + (i - 1.5) * 24,
          mix(P[1], Q[1], u) - 8 + k * Math.sin(u * Math.PI) * 48,
          12 * K.env(0.05, 1.6),
          u * TAU,
          c1,
        );
    }
    K.rings('aural', { w: 'C', t0: 0.4, n: 2, R1: 200, sq: 0.5 });
  }),
  doodle: ofPieces(1.9, 10461, [[0.1, 'typeNormal']], (t, _s, A) => {
    K.dk(0.1);
    const u = span(t, 0.1, 0.9),
      n = Math.ceil(u * 34),
      w = 1 - span(t, 1.6, 1.8);
    if (n > 1)
      K.ln(
        Array.from({ length: n }, (_, i) => [
          A.x - 34 + i * 2,
          A.y - 90 + Math.sin(i * 0.7) * 14 + Math.cos(i * 1.9) * 6,
        ]),
        4 * w,
        'rosa',
      );
    const q: Point = [A.x - 34 + n * 2, A.y - 90 + Math.sin(n * 0.7) * 14];
    if (u > 0 && u < 1) K.gl('pluma', q[0] + 8, q[1] - 14, 17, 0.6, 'aural');
    const f = K.env(1, 1.75);
    K.gl('espiral', A.x - 26, A.y - 60, 11 * f, t * 4, 'oro');
    K.gl('estrella', A.x + 30, A.y - 64, 11 * f, t, 'aural');
    K.tint('A', 'rosa', 0.3, 1, 1.7);
  }),
  entrainment: ofPieces(2, 6917, [[0.1, 'typeNormal']], (t, s) => {
    K.dk(0.15);
    for (const T of [0.1, 0.45, 0.8, 1.15]) {
      K.hop(T, T + 0.26, 16);
      K.hop(T, T + 0.26, 16, 'D');
    }
    s.a.rot = Math.sin(t * 9) * 0.18 * K.env(0.05, 1.7);
    s.d.rot = Math.sin(t * 9) * 0.18 * K.env(0.3, 1.7);
    for (const w of ['A', 'D'] as const)
      K.shots('nota', w === 'A' ? 'rosa' : 'aural', {
        w: [K.pos(w)[0], K.pos(w)[1] - 40],
        to: [K.pos(w)[0], K.pos(w)[1] - 110],
        n: 5,
        t0: 0.1,
        gap: 0.25,
        fl: 0.5,
        spr: 70,
        r: 10,
        face: 0,
        pop: 0,
      });
  }),
  'fillet-away': ofPieces(
    1.8,
    10753,
    [
      [0.1, 'typeNormal'],
      [0.2, 'cut'],
      [0.32, 'cut'],
      [0.44, 'cut'],
      [0.9, 'statRiseHigh'],
    ],
    (t, _s, A) => {
      K.dk(0.4);
      K.cuts('luz', { at: 'A', t0: 0.2, n: 3, gap: 0.12, q: 0.5, dq: 1.6, L: 60, w: 11 });
      K.blinkA(0.3, 0.7);
      for (let i = 0; i < 6; i++) {
        const u = span(t, 0.35 + i * 0.04, 0.9 + i * 0.04);
        if (u > 0 && u < 1)
          K.gl(
            'escudo',
            A.x + (i - 2.5) * 22 * (1 + u),
            A.y + 60 * u * u - 20 * u,
            11 * (1 - u),
            u * 7,
            'rosa',
          );
      }
      K.aura('rojo', { t0: 0.7, t1: 1.7 });
      X.up(3, 'rojo', 0.9, 1.72);
    },
  ),
  flash: ofPieces(
    1.5,
    1799,
    [
      [0.1, 'typeNormal'],
      [0.75, 'statFall'],
    ],
    (_t, _s, A) => {
      K.dk(0.2);
      K.hit(0.3, 'luz', {
        w: 'A',
        n: 0,
        star: 100,
        ring: 180,
        flash: 1,
        push: 0,
        shake: 0,
        sp: 26,
      });
      for (let i = 0; i < 12; i++) {
        const q = (i / 12) * TAU,
          w = K.env(0.3, 0.95, 0.04, 0.5);
        K.ln(
          [
            [A.x + Math.cos(q) * 40, A.y + Math.sin(q) * 40],
            [A.x + Math.cos(q) * 340, A.y + Math.sin(q) * 240],
          ],
          8 * w,
          'luz',
          0.8,
          1,
        );
      }
      K.sway(0.5, 1.1, 3, 40, 'D');
      X.down(1, 'luz', 0.75, 1.42);
    },
  ),
  foresight: ofPieces(1.6, 2745, [[0.1, 'typeNormal']], (t, _s, _A, D, z) => {
    K.dk(0.45);
    K.gl(
      'cadena',
      D.x - 40 + 80 * soft(span(t, 0.15, 0.8)),
      D.y - 10,
      26 * K.env(0.08, 1.1),
      0,
      'oro',
    );
    K.ln(
      [
        [D.x - 40 + 80 * soft(span(t, 0.15, 0.8)) - z * 18, D.y + 10],
        [D.x - 40 + 80 * soft(span(t, 0.15, 0.8)) - z * 36, D.y + 34],
      ],
      7 * K.env(0.08, 1.1),
      'lodo',
    );
    K.tint('D', 'oro', 0.5, 0.6, 1.5, 3);
    K.icon('aviso', 'oro', 0.95, 1.5, { r: 14, dy: -60 });
  }),
  'happy-hour': ofPieces(1.8, 8256, [[0.1, 'typeNormal']], () => {
    K.dk(0.05);
    K.rain('bola', 'oro', { w: 'all', t0: 0.1, t1: 1.4, n: 42, r: 9, slant: 0, fl: 0.5, spin: 5 });
    K.hop(0.1, 0.35, 16);
    K.hop(0.45, 0.7, 16);
    K.hop(0.8, 1.05, 16);
    K.icon('estrella', 'oro', 0.3, 1.7, { w: 'A', r: 18, dy: -86, spin: 2 });
  }),
  'heal-bell': ofPieces(
    1.9,
    3156,
    [
      [0.1, 'typeNormal'],
      [0.9, 'healing'],
    ],
    (t, _s, A) => {
      K.dk(0.15);
      const q = Math.sin(t * 13) * 0.4 * K.env(0.1, 1.2),
        w = K.env(0.05, 1.5);
      K.ln(
        [
          [A.x - 5, A.y - 98],
          [A.x + 5, A.y - 98],
        ],
        6 * w,
        'oro',
      );
      K.gl('escudo', A.x + q * 14, A.y - 80, 20 * w, Math.PI + q, 'oro');
      K.gl('bola', A.x + q * 24, A.y - 60, 6 * w, 0, 'oro');
      K.rings('oro', { w: [A.x, A.y - 80], t0: 0.15, n: 4, gap: 0.25, R1: 170, len: 0.7 });
      K.shots('nota', 'cura', {
        w: [A.x, A.y - 80],
        to: [A.x, A.y - 20],
        n: 4,
        t0: 0.2,
        gap: 0.2,
        fl: 0.6,
        spr: 170,
        r: 10,
        face: 0,
        pop: 0,
      });
      K.heal(0.9, 1.85);
    },
  ),
  'hold-hands': ofPieces(1.8, 8530, [[0.1, 'typeNormal']], (t, s, A, D, z) => {
    K.dk(0.05);
    const u = soft(span(t, 0.1, 0.5)) * (1 - soft(span(t, 1.35, 1.7))),
      M1 = (A.x + D.x) / 2,
      Y1 = (A.foot + D.foot) / 2;
    s.a.x += (M1 - z * 48 - A.x) * u;
    s.a.y += (Y1 - A.foot) * u;
    s.d.x += (M1 + z * 48 - D.x) * u;
    s.d.y += (Y1 - D.foot) * u;
    const q = K.env(0.55, 1.35);
    K.gl('mano', M1 - 8, Y1 - 46, 13 * q, 0, 'luz');
    K.gl('mano', M1 + 8, Y1 - 46, 13 * q, 0, 'rosa', 1, 0, -1);
    K.gl('corazon', M1, Y1 - 112 - 5 * Math.sin(t * 6), 20 * q, 0, 'hada');
  }),
  'lucky-chant': ofPieces(1.8, 5958, [[0.05, 'typeNormal']], (_t, _s, A) => {
    K.dk(0.25);
    K.orbit('estrella', 'oro', { n: 6, R: 74, r: 12, spin: 2, sq: 0.5, t0: 0.05, t1: 1.7 });
    K.shots('nota', 'hada', {
      w: 'M',
      to: [A.x, A.y - 110],
      n: 5,
      t0: 0.1,
      gap: 0.18,
      fl: 0.6,
      spr: 90,
      r: 10,
      face: 0,
      pop: 0,
    });
    K.rings('oro', { t0: 0.4, n: 3, gap: 0.25 });
    K.icon('escudo', 'oro', 0.7, 1.7, { w: 'A', r: 18, dy: -80 });
  }),
  'me-first': ofPieces(1.4, 6002, [[0.1, 'typeNormal']], (_t, s, _A, _D, z) => {
    K.dk(0.35);
    K.icon('aviso', 'rojo', 0.05, 0.45, { w: 'A', r: 16, dy: -82 });
    K.ghosts(0.2, 0.6, 4, 22, 'luz');
    s.a.x += z * 40 * K.env(0.2, 0.8, 0.1, 0.2);
    K.drain('luz', { k: 'espiral', n: 1, t0: 0.25, t1: 0.3, r: 16, arc: 30 });
    K.hit(0.8, 'luz', { w: 'A', n: 0, star: 40, ring: 80, push: 0, shake: 2 });
  }),
  'milk-drink': ofPieces(
    1.8,
    2913,
    [
      [0.1, 'typeNormal'],
      [0.75, 'healing'],
    ],
    (_t, s, A, _D, z) => {
      K.dk(0.15);
      const w = K.env(0.05, 1.1);
      s.a.rot = -z * 0.18 * K.env(0.3, 1.1);
      K.ln(
        [
          [A.mx, A.my - 26],
          [A.mx, A.my + 2],
        ],
        17 * w,
        'luz',
      );
      K.ln(
        [
          [A.mx, A.my - 38],
          [A.mx, A.my - 28],
        ],
        9 * w,
        'aural',
      );
      for (const T of [0.4, 0.6, 0.8]) {
        K.hop(T, T + 0.14, 4);
        K.sparks(T, A.mx, A.my, { n: 5, R: 26, c: 'luz', seed: T * 9 });
      }
      K.heal(0.75, 1.75);
    },
  ),
  'mind-reader': ofPieces(1.7, 2670, [[0.1, 'typeNormal']], (t, _s, A, D) => {
    K.dk(0.5);
    const q = K.env(0.1, 1.5);
    for (let i = 0; i < 3; i++)
      K.ln(
        X.arc(D.x, D.y - 40, 16 + i * 16 + ((t * 26) % 16), 0, TAU),
        3,
        i % 2 ? 'aural' : 'psi',
        q * (1 - i * 0.25),
      );
    K.icon('ojo', 'aural', 0.1, 1.3, { w: 'A', r: 19, dy: -82 });
    K.ln(
      [
        [A.x, A.y - 82],
        [D.x, D.y - 40],
      ],
      2,
      'aural',
      q,
    );
    K.icon('diana', 'rojo', 0.8, 1.6, { r: 22 });
  }),
  'morning-sun': ofPieces(
    2,
    3903,
    [
      [0.1, 'typeNormal'],
      [0.75, 'healing'],
    ],
    (t, s, A) => {
      K.dk(0.05);
      const u = out(span(t, 0.1, 0.8)),
        w = 1 - span(t, 1.7, 1.95);
      s.front.sun.push([s.w / 2, (mix(170, 70, u) * s.h) / 238, 26, w * u, t]);
      K.wash('oro', 0.16, 0.2, 1.8);
      for (let i = 0; i < 5; i++)
        K.ln(
          [
            [s.w / 2, (mix(170, 70, u) * s.h) / 238],
            [A.x - 50 + i * 25, A.foot],
          ],
          7,
          'oro',
          0.3 * K.env(0.5, 1.7),
          1,
        );
      K.heal(0.75, 1.92);
    },
  ),
  'nature-power': ofPieces(1.9, 4482, [[0.05, 'typeNormal']], (t, s, _A, D) => {
    K.dk(0.3);
    for (let i = 0; i < 14; i++) {
      const u = span(t, 0.1 + i * 0.03, 0.75 + i * 0.03),
        x = ((20 + i * 36) * s.w) / 512;
      if (u > 0 && u < 1)
        K.gl(
          (['hoja', 'piedra', 'gota', 'flor'] as const)[i % 4],
          mix(x, D.x, inn(u)),
          mix((230 * s.h) / 238, D.y, inn(u)) - Math.sin(u * Math.PI) * 50,
          13,
          u * 6,
          (['planta', 'roca', 'agua', 'hada'] as const)[i % 4],
        );
    }
    K.rings('cura', { t0: 0.05, n: 2, sq: 0.3, dy: 56 });
    K.hit(0.9, 'cura', { R: 115, star: 54, n: 16, ring: 100, shake: 7 });
  }),
  'noble-roar': ofPieces(
    1.8,
    7845,
    [
      [0.1, 'typeNormal'],
      [1.05, 'statFallLow'],
    ],
    (_t, _s, A) => {
      K.dk(0.4);
      K.lean(0.05, 0.5, -0.2);
      K.size('A', 1.12, 0.2, 1.3);
      for (let i = 0; i < 9; i++) {
        const q = (i / 9) * TAU;
        K.gl(
          'petalo',
          A.x + Math.cos(q) * 40,
          A.y - 40 + Math.sin(q) * 40,
          19 * K.env(0.1, 1.4),
          q + 1.57,
          'oro',
          0.8,
          1,
        );
      }
      K.waves('oro', { t0: 0.4, n: 6, gap: 0.11, r1: 74 });
      K.quake(0.4, 1.2, 4);
      K.sway(0.75, 1.4, 4, 50, 'D');
      X.down(2, 'rojo', 1.05, 1.72);
    },
  ),
  'odor-sleuth': ofPieces(1.7, 5410, [[0.1, 'typeNormal']], (t, _s, A, D, z) => {
    K.dk(0.2);
    for (const T of [0.1, 0.3, 0.5]) K.lean(T, T + 0.16, 0.2);
    for (let i = 0; i < 6; i++) {
      const u = out(span(t, 0.15 + i * 0.1, 0.4 + i * 0.1));
      K.gl(
        'pie',
        mix(A.x + z * 40, D.x - z * 20, i / 5),
        mix(A.foot, D.foot, i / 5) - 2 + (i % 2) * 8,
        9 * u * (1 - span(t, 1.3, 1.5)),
        z * 0.6,
        'oro',
        1,
        1,
        z,
      );
    }
    K.icon('aviso', 'oro', 0.85, 1.6, { w: 'A', r: 15, dy: -82 });
    K.tint('D', 'oro', 0.4, 0.85, 1.5, 3);
  }),
  'pain-split': ofPieces(1.9, 3735, [[0.1, 'typeNormal']], (t, s, A, D) => {
    K.dk(0.45);
    for (const w of ['A', 'D'] as const) {
      const [x, q] = K.pos(w),
        C: Point = [mix(A.x, D.x, 0.5), (78 * s.h) / 238];
      for (let i = 0; i < 7; i++) {
        const u = soft(span(t, 0.1 + i * 0.04, 0.55 + i * 0.04)),
          k = soft(span(t, 0.95 + i * 0.03, 1.35 + i * 0.03));
        if (u > 0 && u < 1)
          K.F(mix(x, C[0], u), mix(q, C[1], u) - Math.sin(u * Math.PI) * 30, 10, 0.2, 'rojo');
        if (k > 0 && k < 1)
          K.F(mix(C[0], x, k), mix(C[1], q, k) - Math.sin(k * Math.PI) * 30, 9, 0.2, 'cura');
      }
      K.rings('cura', { w, t0: 1.4, n: 1 });
    }
    const f = K.env(0.4, 1.25);
    K.gl('corazon', mix(A.x, D.x, 0.5), (78 * s.h) / 238, 24 * f, 0, t < 0.85 ? 'rojo' : 'cura');
    K.ln(
      [
        [mix(A.x, D.x, 0.5), (78 * s.h) / 238 - 24],
        [mix(A.x, D.x, 0.5) - 5, (78 * s.h) / 238 - 6],
        [mix(A.x, D.x, 0.5) + 5, (78 * s.h) / 238 + 6],
        [mix(A.x, D.x, 0.5), (78 * s.h) / 238 + 22],
      ],
      4,
      'luz',
      t > 0.7 ? f : 0,
    );
  }),
  'power-shift': ofPieces(1.7, 10068, [[0.1, 'typeNormal']], (t, _s, A) => {
    K.dk(0.3);
    const u = soft(span(t, 0.35, 0.95)),
      w = K.env(0.05, 1.5),
      Q = u * Math.PI;
    K.gl('puno', A.x + Math.cos(Q) * -52, A.y - 70 - Math.sin(Q) * 24, 19 * w, 0, 'rojo');
    K.gl('hexa', A.x + Math.cos(Q) * 52, A.y - 70 + Math.sin(Q) * 24, 19 * w, 0, 'metal');
    K.ln(X.arc(A.x, A.y - 70, 60, Q + 0.3, Q + 2.6, 0.5), 4 * w, 'oro');
    K.ln(X.arc(A.x, A.y - 70, 60, Q + 3.4, Q + 5.7, 0.5), 4 * w, 'oro');
    K.rings('oro', { t0: 0.95, n: 2 });
  }),
  refresh: ofPieces(1.6, 4738, [[0.1, 'typeNormal']], (t, _s, A) => {
    K.dk(0.1);
    K.drain('veneno', { from: 'A', to: [A.x, A.y - 110], n: 8, t0: 0.1, t1: 0.4, r: 6, arc: 0 });
    K.ln(
      X.arc(A.x, A.y, 60, -1.57, -1.57 + TAU * soft(span(t, 0.3, 0.95)), 0.95),
      6 * (1 - span(t, 1.2, 1.4)),
      'cura',
    );
    K.rise('brillo', 'luz', { t0: 0.5, t1: 1.5, n: 12, r: 8, life: 0.55 });
    K.tint('A', 'luz', 0.5, 0.7, 1.2, 4);
  }),
  'revival-blessing': ofPieces(2.2, 10634, [[0.1, 'typeNormal']], (_t, _s, A) => {
    K.dk(0.55);
    for (let i = 0; i < 5; i++)
      K.ln(
        [
          [A.x - 30 + i * 15, -10],
          [A.x - 50 + i * 25, A.foot],
        ],
        13,
        'oro',
        0.3 * K.env(0.1, 2, 0.3, 0.3),
        1,
      );
    K.gl('ala', A.x - 60, A.y - 30, 36 * K.env(0.4, 1.9), 0.2, 'luz', 0.9, 1, -1);
    K.gl('ala', A.x + 60, A.y - 30, 36 * K.env(0.4, 1.9), -0.2, 'luz', 0.9, 1);
    K.ln(X.arc(A.x, A.y - 88, 26, 0, TAU, 0.3), 5 * K.env(0.6, 1.9), 'oro');
    K.rise('corazon', 'hada', { t0: 0.5, n: 9, r: 10 });
    K.rings('oro', { t0: 0.9, n: 3 });
    K.rise('mas', 'cura', { t0: 0.9, t1: 2.1, n: 10, r: 8 });
  }),
  sharpen: ofPieces(
    1.5,
    2135,
    [
      [0.1, 'typeNormal'],
      [0.8, 'statRise'],
    ],
    (t, s, A, _D, z) => {
      K.dk(0.2);
      for (const T of [0.1, 0.35, 0.6]) {
        K.sparks(T + 0.1, A.x + z * 24, A.y - 6, { n: 12, R: 56, c: 'oro', seed: T * 9 });
        K.ln(
          [
            [A.x - 30, A.y - 30 + span(t, T, T + 0.16) * 40],
            [A.x + 34, A.y - 44 + span(t, T, T + 0.16) * 40],
          ],
          4 * K.env(T, T + 0.2, 0.04, 0.08),
          'metal',
        );
      }
      s.a.s *= 1 + 0.06 * K.env(0.6, 1.3);
      K.gl('brillo', A.x + z * 24, A.y - 40, 17 * K.env(0.75, 1.2), 0, 'luz');
      X.up(1, 'rojo', 0.8, 1.42);
    },
  ),
  'shed-tail': ofPieces(1.8, 10828, [[0.1, 'typeNormal']], (t, s, A, _D, z) => {
    K.dk(0.25);
    K.blinkA(0.1, 0.35);
    const u = out(span(t, 0.3, 0.6)),
      w = 1 - span(t, 1.55, 1.75),
      x = A.x - z * 10 + z * 40 * u,
      q = A.foot;
    if (t > 0.3)
      for (let i = 0; i < 7; i++)
        K.gl(
          'bola',
          x + Math.sin(i * 0.8 + t * 14) * (4 + i * 1.6),
          q - 8 - i * 12,
          (15 - i * 1.7) * w,
          0,
          'cura',
        );
    s.a.x -= z * 150 * inn(span(t, 0.75, 1.1)) * (1 - span(t, 1.55, 1.75));
    s.a.op = 1 - K.env(0.95, 1.75, 0.15, 0.12);
    K.clouds('arena', { w: [A.x - z * 30, A.foot], t0: 0.75, t1: 1.4, n: 6, H: 6, r: 10 });
  }),
  'simple-beam': ofPieces(1.7, 6780, [[0.1, 'typeNormal']], (t, s, A, D) => {
    K.dk(0.35);
    for (let i = 0; i < 9; i++) {
      const u = (t - 0.15 - i * 0.07) / 0.45;
      if (u > 0 && u < 1)
        K.ln(
          X.arc(mix(A.mx, D.x, u), mix(A.my, D.y, u), 9 + 18 * u, 0, TAU, 1, 10),
          4,
          (['hada', 'oro', 'aural'] as const)[i % 3],
        );
    }
    K.gl('espiral', D.x, D.y - 60, 16 * K.env(0.75, 1.6), t * 6, 'hada');
    s.d.rot = Math.sin(t * 7) * 0.12 * K.env(0.75, 1.6);
  }),
  sketch: ofPieces(2, 2378, [[0.1, 'typeNormal']], (t, _s, _A, D) => {
    K.dk(0.2);
    const u = span(t, 0.15, 0.95);
    const P: Point[] = Array.from({ length: 30 }, (_, i): Point => {
      const f = (i / 29) * TAU;
      return [D.x + Math.cos(f) * 56, D.y + Math.sin(f) * 54 + Math.sin(f * 5) * 5];
    }).slice(0, Math.max(2, Math.ceil(u * 30)));
    const w = 1 - span(t, 1.6, 1.85);
    if (u > 0) K.ln(P, 4 * w, 'rosa');
    const e1 = P[P.length - 1];
    if (u > 0 && u < 1) {
      K.gl('pluma', e1[0] + 10, e1[1] - 18, 20, 0.6, 'luz');
    }
    K.drain('rosa', { k: 'carta', n: 1, t0: 1.05, t1: 1.1, r: 19, arc: 60 });
    K.rings('rosa', { t0: 1.6, n: 1 });
  }),
  spotlight: ofPieces(1.7, 8773, [[0.1, 'typeNormal']], (_t, _s, _A, D) => {
    K.dk(0.75);
    const q = K.env(0.1, 1.5, 0.1, 0.2);
    for (let i = 0; i < 9; i++)
      K.ln(
        [
          [D.x + (i - 4) * 3, -10],
          [D.x + (i - 4) * 14, D.foot],
        ],
        13,
        'oro',
        0.28 * q,
        1,
      );
    K.ln(X.arc(D.x, D.foot - 4, 62, 0, TAU, 0.28), 5 * q, 'oro', 0.9, 1);
    K.lz('D', 'oro', 130, q);
    K.icon('estrella', 'oro', 0.5, 1.5, { r: 13, dy: -66, spin: 2 });
  }),
  'stuff-cheeks': ofPieces(
    1.7,
    9551,
    [
      [0.1, 'typeNormal'],
      [0.9, 'statRiseHigh'],
    ],
    (t, s, A) => {
      K.dk(0.15);
      for (let i = 0; i < 5; i++) {
        const u = inn(span(t, 0.05 + i * 0.1, 0.28 + i * 0.1));
        if (u > 0 && u < 1)
          K.gl(
            'bayas',
            A.mx + (i - 2) * 24 * (1 - u),
            mix(A.my - 80, A.my, u),
            14,
            u * 5,
            (['rojo', 'aural', 'oro', 'cura', 'rosa'] as const)[i],
          );
      }
      s.a.s *= 1 + 0.16 * out(span(t, 0.25, 0.8)) * (1 - span(t, 1.3, 1.55));
      K.hop(0.85, 1.05, 8);
      X.up(2, 'metal', 0.9, 1.62);
    },
  ),
  substitute: ofPieces(1.9, 2365, [[0.1, 'typeNormal']], (t, s, A, _D, z) => {
    K.dk(0.3);
    K.blinkA(0.05, 0.4);
    s.a.x -= z * 66 * soft(span(t, 0.35, 0.7)) * (1 - soft(span(t, 1.55, 1.8)));
    const u = out(span(t, 0.45, 0.75)) * (1 - span(t, 1.6, 1.8)),
      x = A.x + z * 24,
      q = A.foot;
    if (u > 0) {
      const c1 = 'cura';
      K.gl('bola', x, q - 26, 27 * u, 0, c1);
      K.gl('bola', x, q - 66, 24 * u, 0, c1);
      for (const k of [-1, 1]) {
        K.gl('semilla', x + k * 15, q - 92, 10 * u, k * 0.3, c1, 1, 1);
        K.gl('bola', x + k * 9, q - 68, 3.5 * u, 0, 'oscuro');
        K.gl('bola', x + k * 19, q - 5, 8 * u, 0, c1);
      }
    }
    K.hit(0.5, 'luz', { w: [x, q - 40], n: 0, star: 40, ring: 60, push: 0 });
    K.clouds('luz', { w: [x, q - 10], t0: 0.45, t1: 1.1, n: 7, H: 20, W: 80, r: 11 });
  }),
  'tearful-look': ofPieces(
    1.7,
    9140,
    [
      [0.1, 'typeNormal'],
      [0.85, 'statFallLow'],
    ],
    (t, _s, A) => {
      K.dk(0.35);
      for (const k of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const u = (t - 0.15 - i * 0.22) / 0.5;
          if (u > 0 && u < 1)
            K.gl('gota', A.x + k * 13 + k * 12 * u, A.y - 34 + 50 * u * u, 7, 0, 'agua');
        }
      K.gl('ojo', A.x - 14, A.y - 78, 13 * K.env(0.08, 1.3), 0, 'aural');
      K.gl('ojo', A.x + 14, A.y - 78, 13 * K.env(0.08, 1.3), 0, 'aural');
      K.tint('D', 'aural', 0.3, 0.6, 1.4);
      X.down(2, 'rojo', 0.85, 1.62);
    },
  ),
  teatime: ofPieces(1.9, 9533, [[0.1, 'typeNormal']], (t) => {
    K.dk(0.1);
    for (const w of ['A', 'D'] as const) {
      const [x, q] = K.pos(w),
        k = K.env(0.1, 1.6);
      K.ln(
        [
          [x - 14, q - 66],
          [x + 14, q - 66],
        ],
        19 * k,
        'luz',
      );
      K.ln(X.arc(x + 21, q - 66, 7, -1.4, 1.4), 4 * k, 'luz');
      K.ln(
        [
          [x - 18, q - 54],
          [x + 18, q - 54],
        ],
        4 * k,
        'rosa',
      );
      for (let i = 0; i < 2; i++)
        K.ln(
          Array.from({ length: 7 }, (_, n) => [
            x - 6 + i * 12 + Math.sin(n + t * 6 + i) * 3,
            q - 80 - n * 4,
          ]),
          2,
          'viento',
          0.8 * k,
        );
      K.icon('bayas', 'rojo', 0.7, 1.5, { w, r: 11, dy: -20 });
    }
  }),
  'tidy-up': ofPieces(
    1.8,
    10903,
    [
      [0.1, 'typeNormal'],
      [1, 'statRiseHigh'],
    ],
    (t, _s, A, _D, z) => {
      K.dk(0.05);
      const k = Math.sin(t * 12) * 34 * K.env(0.05, 1.1),
        w = K.env(0.05, 1.2);
      K.ln(
        [
          [A.x + z * 40 + k, A.foot - 6],
          [A.x + z * 24 + k * 0.4, A.foot - 76],
        ],
        5 * w,
        'lodo',
      );
      for (let i = 0; i < 5; i++)
        K.ln(
          [
            [A.x + z * 40 + k, A.foot - 14],
            [A.x + z * 40 + k * 1.2 + (i - 2) * 7, A.foot],
          ],
          4 * w,
          'oro',
        );
      K.clouds('arena', {
        w: [A.x + z * 60, A.foot - 4],
        t0: 0.1,
        t1: 1.2,
        n: 7,
        H: 6,
        W: 110,
        r: 9,
      });
      for (let i = 0; i < 6; i++)
        K.gl(
          'brillo',
          A.x + (rnd(i) - 0.5) * 170,
          A.foot - 10 - rnd(i + 3) * 80,
          11 * K.env(0.8 + i * 0.06, 1.4 + i * 0.06),
          0,
          'luz',
        );
      X.up(2, 'rojo', 1, 1.72);
    },
  ),
  wish: ofPieces(1.9, 4371, [[0.1, 'typeNormal']], (t, s) => {
    K.dk(0.6);
    for (let i = 0; i < 7; i++)
      K.gl(
        'brillo',
        ((40 + i * 70) * s.w) / 512,
        ((24 + ((i * 37) % 50)) * s.h) / 238,
        7 * K.env(0.05 + i * 0.05, 1.8),
        0,
        'luz',
      );
    const u = span(t, 0.3, 1.1);
    if (u > 0 && u < 1)
      for (let k = 0; k < 12; k++) {
        const f = u - k * 0.025;
        if (f > 0)
          K.gl(
            k ? 'bola' : 'estrella',
            (mix(460, 60, f) * s.w) / 512,
            ((16 + 70 * f) * s.h) / 238,
            k ? 8 - k * 0.6 : 17,
            f * 9,
            'oro',
            1 - k / 13,
          );
      }
    K.gather('oro', 0.1, 1, { R: 60, n: 10 });
    K.icon('corazon', 'hada', 0.9, 1.8, { w: 'A', r: 13, dy: -82 });
  }),
  'wish:hit': part(
    1.6,
    [
      [0.1, 'typeFairy'],
      [0.55, 'healing'],
    ],
    (t, _s, A) => {
      K.dk(0.4);
      const u = inn(span(t, 0.05, 0.55));
      if (t < 0.56)
        for (let k = 0; k < 9; k++) {
          const f = u - k * 0.04;
          if (f > 0)
            K.gl(
              k ? 'bola' : 'estrella',
              mix(A.x + 130, A.x, f),
              mix(-20, A.y - 20, f),
              k ? 8 - k * 0.7 : 18,
              f * 9,
              'oro',
              1 - k / 10,
            );
        }
      K.hit(0.55, 'oro', { w: 'A', n: 0, star: 46, ring: 100, push: 0, sp: 18, shake: 0 });
      K.heal(0.6, 1.55);
    },
  ),
} satisfies Record<string, OwnMove>;
