import { Draw, OwnMove } from '../frame';
import { boltPts, go } from '../kit';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';
import { charged, charging, holding, unleashed } from './turns';

const shocks: Draw = (t) => {
  K.crackle(0.1, 99, { w: 'M', n: 5, R: 26 });
  K.lz('M', 'elec', 80, span(t, 0.1, 0.6));
};

type Point = [x: number, y: number];

const MOVES: Record<string, OwnMove> = {
  'aura-wheel': ofPieces(
    1.9,
    2365,
    [
      [0.1, 'typeElectric'],
      [0.78, 'heavyBlow'],
      [1.2, 'statRise'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.5);
      const [x, q] = K.pos('A'),
        w = K.env(0.08, 1.2, 0.2, 0.15);
      K.ln(X.arc(x, q, 58, t * 20, t * 20 + 5.4, 1, 26), 10 * w, 'elec');
      K.ln(X.arc(x, q, 44, -t * 16, -t * 16 + 4, 1, 20), 5 * w, 'oro');
      s.a.rot = z * t * 14 * w;
      X.R(0.76, { in: 0.4, arc: 0 });
      K.hit(0.78, 'elec', { R: 120, star: 70, n: 20, ring: 100, shake: 8, flash: 0.3 });
      X.up(1, 'aural', 1.2, 1.85);
    },
  ),
  'bolt-beak': ofPieces(
    1.7,
    2197,
    [
      [0.1, 'typeElectric'],
      [0.6, 'sting'],
    ],
    () => {
      K.dk(0.45);
      X.R(0.58, { in: 0.24, arc: 30 });
      K.strike('cuerno', 'elec', 0.4, 0.6, { r: 36, dist: 120 });
      K.hit(0.6, 'elec', { star: 64, n: 12, ring: 80, flash: 0.3, shake: 8 });
      K.bolt(0.62, { w: 5 });
      K.crackle(0.62, 1.2, { n: 6 });
    },
  ),
  'bolt-strike': ofPieces(
    2.2,
    889,
    [
      [0.1, 'typeElectric'],
      [0.3, 'typeElectric'],
      [0.5, 'typeElectric'],
      [0.97, 'explosion'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.8);
      K.wash('aural', 0.16, 0.1, 2);
      for (const T of [0.12, 0.3, 0.5]) K.bolt(T, { to: 'A', w: 6 });
      const u = out(span(t, 0.55, 0.72)),
        f = inn(span(t, 0.8, 0.97)),
        k = soft(span(t, 1.35, 1.8));
      s.a.y = (-190 * u * (1 - f) + (D.foot - A.foot) * f) * (1 - k);
      s.a.x = z * (Math.abs(D.x - A.x) - 16) * f * (1 - k);
      K.aura('elec', { t0: 0.2, t1: 1.3, size: 16 });
      if (t > 0.8 && t < 1.05)
        K.ln(
          [
            [A.x, A.y - 190],
            [D.x, D.y],
          ],
          20,
          'aural',
          0.8,
          1,
        );
      X.big(0.97, 'elec', { R: 180, star: 104, ring: 170, flash: 0.8, shake: 14 });
    },
  ),
  'buzzy-buzz': ofPieces(
    1.8,
    2091,
    [
      [0.05, 'typeElectric'],
      [0.75, 'impact'],
    ],
    (t, s, A, D) => {
      K.dk(0.45);
      K.aura('elec', { t0: 0.05, t1: 0.7 });
      for (let i = 0; i < 14; i++) {
        const u = span(t, 0.3 + i * 0.03, 0.68 + i * 0.03);
        if (u > 0 && u < 1)
          K.gl(
            'chispa',
            mix(A.mx, D.x, u),
            mix(A.my, D.y, u) + Math.sin(u * 16 + i) * 22,
            13,
            0,
            'elec',
          );
      }
      K.hit(0.75, 'elec', { star: 46, n: 10 });
      K.crackle(0.75, 1.7, { n: 8, R: 54 });
      if (t > 0.8 && t < 1.6) s.d.x += Math.floor(t * 14) % 2 ? 3 : -3;
    },
  ),
  'double-shock': ofPieces(
    2,
    3249,
    [
      [0.05, 'typeElectric'],
      [0.88, 'heavyBlow'],
    ],
    () => {
      K.dk(0.65);
      K.crackle(0.05, 0.7, { w: 'A', n: 8 });
      X.R(0.7, { stay: 0.5 });
      for (const k of [-1, 1])
        K.strike('palma', 'elec', 0.66, 0.88, { r: 30, q: k > 0 ? 0 : Math.PI, dist: 90 });
      X.big(0.88, 'elec', { R: 160, star: 90, flash: 0.7 });
      K.crackle(0.9, 1.4, { n: 9, R: 70 });
      K.tint('A', 'oscuro', 0.4, 1.35, 1.95);
    },
  ),
  electrify: ofPieces(1.7, 1375, [[0.1, 'typeElectric']], () => {
    K.dk(0.45);
    K.bolt(0.2, { from: 'A', w: 4, len: 0.3 });
    K.crackle(0.4, 1.5, { n: 9, R: 56 });
    K.tint('D', 'elec', 0.6, 0.4, 1.6);
    K.orbit('rayo', 'elec', { w: 'D', n: 4, R: 58, r: 12, t0: 0.5, t1: 1.6, sq: 0.5 });
  }),
  'electro-drift': ofPieces(
    2.2,
    3143,
    [
      [0.05, 'typeElectric'],
      [0.97, 'heavyBlow'],
    ],
    (_t, _s, A, D, z) => {
      K.dk(0.7);
      K.aura('psi', { t0: 0.05, t1: 0.9, size: 14 });
      K.crackle(0.1, 0.9, { w: 'A', n: 7, p: 'psi' });
      X.R(0.96, { in: 0.24, gap: 14, arc: 0 });
      for (let i = 0; i < 6; i++)
        K.ln(
          [
            [A.x - z * 120, A.y + (i - 2.5) * 20],
            [D.x + z * 120, D.y + (i - 2.5) * 16],
          ],
          4 * K.env(0.72, 1.2, 0.1, 0.3),
          (['elec', 'psi', 'aural'] as const)[i % 3],
          0.8,
        );
      X.big(0.97, 'elec', { R: 165, star: 90 });
      K.rings('psi', { w: 'D', t0: 1, n: 3, R1: 130 });
    },
  ),
  'electro-shot': ofPieces(
    2.2,
    3386,
    [
      [0, 'charge'],
      [0.2, 'statRise'],
      [0.8, 'typeElectric'],
      [0.95, 'explosion'],
    ],
    () => {
      K.dk(0.7);
      K.gather('elec', 0.05, 0.75, { w: 'M', R: 130, n: 32 });
      K.crackle(0.2, 0.8, { w: 'M', n: 5, R: 26 });
      K.beam('elec', 0.8, 1.55, { w: 20, over: 120, jag: 1 });
      K.beam('luz', 0.84, 1.5, { w: 8, over: 120 });
      X.big(0.95, 'elec', { star: 70 });
      X.up(1, 'rosa', 0.2, 0.8);
    },
  ),
  electroweb: ofPieces(
    1.8,
    584,
    [
      [0.1, 'typeElectric'],
      [0.66, 'impact'],
      [1, 'statFall'],
    ],
    (t, _s, A, D) => {
      K.dk(0.4);
      const u = out(span(t, 0.15, 0.65)),
        w = 1 - span(t, 1.45, 1.7),
        x = mix(A.mx, D.x, u),
        q = mix(A.my, D.y, u),
        k = 14 + 58 * u;
      if (t > 0.15) {
        for (let i = 0; i < 8; i++) {
          const Q = (i / 8) * TAU;
          K.ln(
            [
              [x, q],
              [x + Math.cos(Q) * k, q + Math.sin(Q) * k * 0.9],
            ],
            2.6 * w,
            'elec',
          );
        }
        for (const f of [0.4, 0.7, 1]) K.ln(X.arc(x, q, k * f, 0, TAU, 0.9, 8), 2.6 * w, 'luz');
      }
      K.hit(0.66, 'elec', { star: 30, n: 0, ring: 0 });
      K.crackle(0.66, 1.6, { n: 6, R: 56 });
      X.down(1, 'aural', 1, 1.7);
    },
  ),
  'fusion-bolt': ofPieces(
    2.2,
    1026,
    [
      [0.1, 'typeElectric'],
      [0.97, 'explosion'],
    ],
    (t, _s, A, D) => {
      K.dk(0.7);
      const u = out(span(t, 0.08, 0.6)),
        k = inn(span(t, 0.72, 0.97)),
        x = mix(A.x, D.x, k),
        q = mix(A.y - 100, D.y, k);
      if (t < 0.98) {
        for (let i = 0; i < 9; i++) {
          const Q = Math.floor(t * 20) + i;
          K.ln(
            boltPts(Q, x, q, x + Math.cos(i * 0.7) * 56 * u, q + Math.sin(i * 0.7) * 56 * u, 5, 12),
            3,
            i % 2 ? 'aural' : 'elec',
          );
        }
        for (let i = 0; i < 9; i++)
          K.F(
            x + Math.cos(i) * 14 * u,
            q + Math.sin(i) * 14 * u,
            22 * u,
            0.1,
            i % 2 ? 'aural' : 'elec',
          );
        K.lz([x, q], 'aural', 170, u);
      }
      X.big(0.97, 'aural', { R: 165, star: 90 });
      K.crackle(0.98, 1.8, { n: 9, R: 74 });
    },
  ),
  'ion-deluge': ofPieces(1.8, 1132, [[0.1, 'typeElectric']], () => {
    K.dk(0.4);
    K.wash('elec', 0.18, 0.15, 1.6);
    K.rain('chispa', 'elec', {
      w: 'all',
      t0: 0.15,
      t1: 1.3,
      n: 60,
      r: 7,
      slant: 0,
      fl: 0.5,
      pop: 0.4,
    });
    K.rings('elec', { t0: 0.1, n: 4, R1: 340, len: 0.8, sq: 0.5 });
  }),
  overdrive: ofPieces(
    2,
    2471,
    [
      [0.1, 'typeElectric'],
      [0.6, 'impact'],
      [0.9, 'impact'],
      [1.25, 'impact'],
    ],
    (t, s) => {
      K.dk(0.5);
      s.a.rot = Math.sin(t * 18) * 0.1 * K.env(0.05, 1.6);
      for (let i = 0; i < 3; i++)
        K.waves((['elec', 'rosa', 'psi'] as const)[i], {
          t0: 0.15 + i * 0.1,
          n: 5,
          gap: 0.22,
          r1: 60 + i * 12,
          wob: 8,
        });
      K.shots('nota', 'elec', { n: 6, t0: 0.2, gap: 0.17, fl: 0.4, r: 13, face: 0, spr: 90 });
      K.quake(0.4, 1.5, 4);
      for (const T of [0.6, 0.9, 1.25]) K.hit(T, 'elec', { star: 36, n: 6, ring: 60 });
    },
  ),
  'parabolic-charge': ofPieces(
    2,
    1455,
    [
      [0.1, 'typeElectric'],
      [0.8, 'impact'],
      [1.35, 'healing'],
    ],
    (_t, _s, A, _D, z) => {
      K.dk(0.5);
      for (let i = 0; i < 5; i++)
        K.ln(
          X.arc(
            A.x,
            A.y - 30,
            34 + i * 13,
            z > 0 ? -1.2 : Math.PI - 1.2,
            z > 0 ? 1.2 : Math.PI + 1.2,
            1,
          ),
          3 * K.env(0.1 + i * 0.05, 0.9),
          i % 2 ? 'oro' : 'elec',
        );
      K.waves('elec', { t0: 0.35, n: 5, gap: 0.09, r1: 56 });
      K.hit(0.8, 'elec', { star: 46, n: 12 });
      K.crackle(0.75, 1.3, { n: 5 });
      K.drain('elec', { n: 12, t0: 1, t1: 1.4, r: 8 });
      K.heal(1.35, 1.95, 'A', 'elec');
    },
  ),
  'pika-papow': ofPieces(
    2.1,
    1954,
    [
      [0.1, 'typeElectric'],
      [0.29, 'typeElectric'],
      [0.47, 'typeElectric'],
      [0.65, 'typeElectric'],
      [0.83, 'typeElectric'],
      [1.05, 'explosion'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.7);
      for (let i = 0; i < 9; i++) {
        const T = 0.2 + i * 0.09,
          x = D.x + (rnd(i) - 0.5) * 120;
        K.bolt(T, {
          x: x - D.x + 40,
          to: [x, D.foot - rnd(i + 2) * 70],
          w: 3 + i * 0.5,
          len: 0.22,
        });
      }
      K.icon('corazon', 'rojo', 0.05, 0.6, { w: 'A', r: 14, dy: -80, mode: 'beat' });
      X.big(1.05, 'elec', { star: 86 });
      K.rise('corazon', 'hada', { w: 'D', t0: 1.1, t1: 2, n: 5, r: 8 });
    },
  ),
  'plasma-fists': ofPieces(
    2,
    1742,
    [
      [0.05, 'typeElectric'],
      [0.68, 'punch'],
      [0.9, 'heavyBlow'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.65);
      K.crackle(0.05, 0.7, { w: 'A', n: 7 });
      X.R(0.62, { stay: 0.7 });
      K.strike('puno', 'aural', 0.52, 0.68, { r: 34, dy: -16, dist: 110 });
      K.strike('puno', 'elec', 0.72, 0.9, { r: 42, dy: 10, dist: 120 });
      K.hit(0.68, 'aural', { star: 50, n: 8 });
      X.big(0.9, 'elec', { R: 150 });
      for (const k of [-1, 1]) K.bolt(0.92, { x: k * 90, to: [D.x + k * 90, D.foot], w: 5 });
    },
  ),
  'rising-voltage': ofPieces(
    1.9,
    2763,
    [
      [0.1, 'typeElectric'],
      [0.75, 'impact'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.5);
      for (let i = 0; i < 6; i++) {
        const T = 0.2 + i * 0.07,
          x = D.x + (i - 2.5) * 26,
          w = K.env(T, T + 0.8, 0.08, 0.2);
        if (w > 0)
          K.ln(
            boltPts(
              Math.floor(t * 18) + i * 7,
              x,
              D.foot + 4,
              x + (i - 2.5) * 6,
              D.foot - 130 * out(span(t, T, T + 0.3)),
              7,
              20,
            ),
            4.5 * w,
            i % 2 ? 'luz' : 'elec',
          );
      }
      K.hit(0.75, 'elec', { a: -1.57, open: 1.6, R: 120, n: 20, star: 56, shake: 7 });
      K.rings('elec', { w: [D.x, D.foot - 4], t0: 0.3, n: 3, sq: 0.3, R1: 110 });
    },
  ),
  'supercell-slam': ofPieces(
    2.1,
    3722,
    [
      [0.1, 'typeElectric'],
      [0.3, 'typeElectric'],
      [0.93, 'explosion'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.6);
      const u = span(t, 0.15, 0.93),
        k = soft(span(t, 1.35, 1.75));
      K.bolt(0.3, { to: [mix(A.x, D.x, 0.3), A.y - 150], w: 5 });
      go(s, soft(u) * (1 - k), 0, 6);
      s.a.y -= 150 * Math.sin(Math.PI * u);
      s.a.rot = z * 1.5 * K.env(0.4, 1.3);
      const [x, q] = K.pos('A');
      if (u < 1) K.crackle(0.35, 0.95, { w: [x, q], n: 6 });
      X.big(0.93, 'elec', { a: -1.57, open: 2.6, R: 150, shake: 12 });
      for (const g1 of [-1, 1]) K.bolt(0.95, { x: g1 * 80, to: [D.x + g1 * 80, D.foot], w: 5 });
    },
  ),
  'thunder-cage': ofPieces(
    2.1,
    2838,
    [
      [0.1, 'typeElectric'],
      [0.25, 'typeElectric'],
      [0.7, 'impact'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.55);
      const u = out(span(t, 0.25, 0.55)),
        w = 1 - span(t, 1.7, 1.95);
      for (let i = 0; i < 7; i++) {
        const Q = (i / 7) * TAU,
          x = D.x + Math.cos(Q) * 62,
          q = D.foot + Math.sin(Q) * 16;
        K.ln(
          boltPts(Math.floor(t * 14) + i * 5, x, q, x, q - 130 * u, 6, 9),
          4.4 * w,
          'elec',
          1,
          Math.sin(Q) < 0,
        );
      }
      if (u > 0.9) K.ln(X.arc(D.x, D.foot - 130, 62, 0, TAU, 0.26), 4 * w, 'oro');
      K.bolt(0.25, { w: 6 });
      K.crackle(0.6, 1.7, { n: 5 });
      K.hit(0.7, 'elec', { star: 46, n: 12 });
    },
  ),
  thunderclap: ofPieces(
    1.3,
    3492,
    [
      [0.1, 'typeElectric'],
      [0.3, 'typeElectric'],
      [0.38, 'explosion'],
      [0.42, 'typeElectric'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.7);
      K.bolt(0.3, { w: 9, len: 0.34 });
      K.hit(0.38, 'elec', { star: 66, n: 10, ring: 100, flash: 0.6, shake: 9 });
      for (const k of [-1, 1]) K.bolt(0.42, { x: k * 50, to: [D.x + k * 50, D.foot], w: 3 });
    },
  ),
  'volt-switch': ofPieces(
    1.8,
    478,
    [
      [0.03, 'typeElectric'],
      [0.7, 'impact'],
      [1.15, 'impact'],
    ],
    (t, s, A, D) => {
      K.dk(0.45);
      K.gather('elec', 0.03, 0.35, { w: 'M', R: 60 });
      const u = span(t, 0.4, 0.7),
        k = span(t, 0.8, 1.15);
      if (u > 0 && u < 1) K.F(mix(A.mx, D.x, u), mix(A.my, D.y, u), 22, 0.1, 'elec');
      if (k > 0 && k < 1)
        K.F(mix(D.x, A.x, k), mix(D.y, A.y, k) - Math.sin(k * Math.PI) * 50, 16, 0.1, 'elec');
      K.hit(0.7, 'elec', { star: 52, n: 14, ring: 80 });
      K.crackle(0.7, 1.2, { n: 5 });
      s.a.op = 1 - K.env(1.15, 1.75, 0.06, 0.12);
      K.hit(1.15, 'elec', { w: 'A', n: 0, star: 34, ring: 70, push: 0 });
    },
  ),
  'volt-tackle': ofPieces(
    2.2,
    341,
    [
      [0.05, 'typeElectric'],
      [0.95, 'heavyBlow'],
    ],
    (t, _s, _A, _D, z) => {
      K.dk(0.7);
      K.crackle(0.05, 0.8, { w: 'A', n: 9, R: 64 });
      K.aura('elec', { t0: 0.15, t1: 1, size: 18, n: 44 });
      X.R(0.93, { in: 0.3, gap: 22, back: 22, arc: 0 });
      if (t > 0.62 && t < 0.98) {
        const [x, q] = K.pos('A');
        for (let i = 0; i < 24; i++)
          K.F(x - z * i * 10, q + (rnd(i) - 0.5) * 60, 20 - i * 0.7, i / 24, 'elec');
      }
      X.big(0.95, 'elec', { R: 170, star: 96, ring: 160, flash: 0.8, shake: 12 });
      K.bolt(0.97, { w: 8 });
      X.recoil(1.6, 'e');
    },
  ),
  'wild-charge': ofPieces(
    2,
    752,
    [
      [0.05, 'typeElectric'],
      [0.78, 'heavyBlow'],
    ],
    () => {
      K.dk(0.55);
      K.crackle(0.05, 0.6, { w: 'A', n: 7 });
      K.lean(0.1, 0.6, 0.3);
      X.R(0.76, { in: 0.28, back: 18, arc: 4 });
      K.ghosts(0.46, 0.8, 4, 22, 'elec');
      K.hit(0.78, 'elec', { R: 130, n: 24, star: 80, ring: 110, flash: 0.5, shake: 10 });
      K.crackle(0.78, 1.4, { n: 7, R: 60 });
      X.recoil(1.4, 'e');
    },
  ),
  'wildbolt-storm': ofPieces(
    2.3,
    3037,
    [
      [0.1, 'typeElectric'],
      [0.45, 'typeElectric'],
      [0.75, 'impact'],
      [0.89, 'typeElectric'],
      [1.11, 'typeElectric'],
      [1.4, 'impact'],
      [1.55, 'typeElectric'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.7);
      K.tornado('viento', { t0: 0.15, t1: 2.1, R0: 26, R1: 86, h: 1.6, turns: 4, n: 60 });
      for (let i = 0; i < 6; i++)
        K.bolt(0.45 + i * 0.22, {
          x: i % 2 ? 60 : -60,
          to: [D.x + (rnd(i) - 0.5) * 110, D.foot - 10],
          w: 4 + (i % 3),
        });
      K.hit(0.75, 'elec', { star: 40, n: 12 });
      K.hit(1.4, 'elec', { star: 60, n: 16, ring: 110, flash: 0.3 });
    },
  ),
  'zing-zap': ofPieces(
    1.7,
    1481,
    [
      [0.1, 'typeElectric'],
      [0.62, 'heavyBlow'],
    ],
    (t) => {
      K.dk(0.4);
      K.spin(0.15, 0.6, 2);
      X.R(0.6, { arc: 30, in: 0.42 });
      for (let i = 0; i < 8; i++) {
        const Q = (i / 8) * TAU + t * 14,
          [x, q] = K.pos('A');
        K.gl(
          'aguja',
          x + Math.cos(Q) * 50,
          q + Math.sin(Q) * 50,
          13 * K.env(0.1, 1),
          Q + 1.57,
          'elec',
        );
      }
      K.hit(0.62, 'elec', { star: 56, n: 10, ring: 80, shake: 7 });
      K.crackle(0.62, 1.3, { n: 6 });
    },
  ),
  'zippy-zap': ofPieces(
    1.3,
    1786,
    [
      [0.1, 'typeElectric'],
      [0.42, 'heavyBlow'],
    ],
    (_t, _s, A, D) => {
      K.dk(0.45);
      const P: Point[] = [
          [A.x, A.y],
          [mix(A.x, D.x, 0.35), A.y - 90],
          [mix(A.x, D.x, 0.65), D.y + 50],
          [D.x, D.y],
        ],
        w = K.env(0.08, 0.7, 0.1, 0.25);
      K.ln(P, 7 * w, 'elec');
      X.R(0.4, { in: 0.2, back: 0 });
      K.ghosts(0.2, 0.45, 4, 22, 'elec');
      K.hit(0.42, 'elec', { star: 66, n: 8, ring: 90, flash: 0.3, shake: 7 });
    },
  ),
  'electro-shot:1': charging(
    'elec',
    1.4,
    [
      [0.03, 'typeElectric'],
      [0.15, 'charge'],
    ],
    shocks,
  ),
  'electro-shot:wait': charged('elec', shocks),
  'thunder-cage:n': holding(
    [
      [0.03, 'typeElectric'],
      [0.35, 'damage'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.3);
      for (let i = 0; i < 7; i++) {
        const Q = (i / 7) * TAU,
          x = D.x + Math.cos(Q) * 62,
          q = D.foot + Math.sin(Q) * 16;
        K.ln(
          boltPts(Math.floor(t * 14) + i * 5, x, q, x, q - 130, 6, 9),
          4.4 * K.env(0.02, 1),
          'elec',
          1,
          Math.sin(Q) < 0,
        );
      }
      K.crackle(0.25, 0.95, { n: 8 });
    },
  ),
};
MOVES['electro-shot:2'] = unleashed(MOVES['electro-shot'], 0.72, [
  [0.05, 'typeElectric'],
  [0.2, 'statRise'],
  [0.95, 'explosion'],
]);

export default MOVES;
