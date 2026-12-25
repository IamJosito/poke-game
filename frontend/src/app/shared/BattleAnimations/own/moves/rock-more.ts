import { Draw, OwnMove } from '../frame';
import { inn, mix, out, rnd, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';
import { charged, charging, holding, resting, unleashed } from './turns';

/** The stars that go round whoever is about to throw Meteor Beam */
const stars: Draw = (t, _s, A) => {
  for (let i = 0; i < 6; i++) {
    const q = (i / 6) * TAU + t * Math.PI;
    K.gl(
      'estrella',
      A.x + Math.cos(q) * 70,
      A.y - 20 + Math.sin(q) * 26,
      10 * span(t, 0.2 + i * 0.05, 0.5 + i * 0.05),
      q,
      'oro',
      1,
      Math.sin(q) < 0,
    );
  }
};

const MOVES: Record<string, OwnMove> = {
  accelerock: ofPieces(
    1.3,
    858,
    [
      [0.1, 'typeRock'],
      [0.4, 'punch'],
    ],
    () => {
      K.dk(0.25);
      K.ghosts(0.14, 0.45, 4, 24, 'arena');
      X.R(0.38, { in: 0.18, back: 0 });
      K.strike('piedra', 'roca', 0.26, 0.4, { r: 28, dist: 100, tail: 1 });
      K.hit(0.4, 'roca', { star: 44, n: 10, size: 7 });
    },
  ),
  'diamond-storm': ofPieces(
    2.1,
    814,
    [
      [0.05, 'typeRock'],
      [0.9, 'impact'],
      [1.35, 'statRiseHigh'],
    ],
    () => {
      K.dk(0.55);
      K.orbit('gema', 'aural', { n: 9, R: 70, r: 14, t0: 0.05, t1: 0.6, spin: 3 });
      K.shots('gema', 'aural', {
        n: 20,
        t0: 0.4,
        gap: 0.035,
        fl: 0.34,
        r: 14,
        spr: 110,
        spin: 6,
        arc: 26,
      });
      K.shots('gema', 'rosa', { n: 10, t0: 0.45, gap: 0.07, fl: 0.34, r: 11, spr: 120, spin: 6 });
      K.hit(0.9, 'aural', { R: 100, n: 0, star: 60, ring: 100, sp: 30, flash: 0.35 });
      X.up(2, 'metal', 1.35, 2);
    },
  ),
  'head-smash': ofPieces(
    2.2,
    584,
    [
      [0.05, 'typeRock'],
      [0.85, 'quake'],
    ],
    () => {
      K.dk(0.55);
      K.lean(0.1, 0.6, 0.5);
      K.gather('roca', 0.05, 0.5, { R: 80, k: 'piedra', r: 7, n: 12 });
      X.R(0.84, { in: 0.22, back: 26, gap: 26, arc: 6 });
      K.strike('piedra', 'roca', 0.66, 0.85, { r: 44, dist: 130 });
      X.big(0.85, 'roca', { star: 96, shake: 13, n: 20 });
      K.cracks('roca', 0.85, 1.8, { L: 130 });
      X.recoil(1.55, 'r');
    },
  ),
  'meteor-beam': ofPieces(
    2.2,
    1163,
    [
      [0, 'charge'],
      [0.8, 'typeRock'],
      [0.95, 'explosion'],
    ],
    () => {
      K.dk(0.75);
      K.rain('estrella', 'oro', {
        w: 'A',
        t0: 0.05,
        t1: 0.6,
        n: 12,
        r: 9,
        W: 160,
        spin: 4,
        pop: 0,
      });
      K.gather('oro', 0.1, 0.75, { R: 120, n: 28 });
      K.beam('roca', 0.8, 1.6, { w: 19, over: 100, jag: 1 });
      K.beam('oro', 0.84, 1.55, { w: 9, over: 100 });
      K.shots('piedra', 'roca', { n: 10, t0: 0.82, gap: 0.06, fl: 0.24, r: 11, spin: 8, spr: 50 });
      X.big(0.95, 'roca', { star: 0 });
    },
  ),
  'mighty-cleave': ofPieces(
    1.8,
    1636,
    [
      [0.1, 'typeRock'],
      [0.72, 'cut'],
    ],
    () => {
      K.dk(0.5);
      X.R(0.68, { arc: 70, in: 0.42 });
      K.strike('espada', 'roca', 0.5, 0.72, { r: 48, q: -1.57, dist: 130, rot: Math.PI });
      K.cuts('oro', { t0: 0.7, q: 1.57, L: 120, w: 20, c: 0, len: 0.5 });
      K.hit(0.72, 'roca', { star: 66, R: 110, n: 18, ring: 90, shake: 10, flash: 0.35 });
      K.cracks('roca', 0.72, 1.7);
    },
  ),
  'rock-tomb': ofPieces(
    1.9,
    279,
    [
      [0.1, 'typeRock'],
      [1.1, 'statFall'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.4);
      [
        [-52, 0],
        [52, 0.1],
        [-28, 0.22],
        [28, 0.3],
        [0, 0.42],
      ].forEach(([x, T], i) => {
        const u = inn(span(t, 0.15 + T, 0.42 + T)),
          w = 1 - span(t, 1.55, 1.8);
        if (t > 0.15 + T)
          K.gl(
            'piedra',
            D.x + x,
            mix(-40, D.foot - 14 - (i > 1 ? 30 : 0) - (i > 3 ? 26 : 0), u),
            26 * w,
            i,
            'roca',
            1,
            i % 2 === 1 && i > 1,
          );
        K.hit(0.42 + T, 'roca', {
          w: [D.x + x, D.foot - 20],
          n: 0,
          star: 0,
          ring: 0,
          sp: 8,
          shake: 5,
          push: 2,
        });
      });
      X.down(1, 'aural', 1.1, 1.8);
    },
  ),
  'rock-wrecker': ofPieces(
    2.2,
    509,
    [
      [0.1, 'typeRock'],
      [0.96, 'quake'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.6);
      const u = out(span(t, 0.1, 0.6)),
        f = inn(span(t, 0.68, 0.96)),
        x = mix(A.x, D.x, f),
        q = mix(A.y - 110, D.y, f);
      if (t < 0.97) {
        K.gl('piedra', x, q, 58 * u, f * 4 * z, 'roca');
        for (let i = 0; i < 5; i++)
          K.gl(
            'piedra',
            x + Math.cos(i * 1.3 + t * 3) * 90 * (1 - u),
            q + Math.sin(i * 1.3 + t * 3) * 70 * (1 - u),
            16 * (1 - u),
            i,
            'roca',
          );
      }
      X.big(0.96, 'roca', { R: 150, star: 90, shake: 13 });
      K.shots('piedra', 'roca', {
        w: 'D',
        to: [D.x, D.foot],
        n: 11,
        t0: 0.97,
        gap: 0.01,
        fl: 0.7,
        spr: 280,
        arc: 130,
        r: 14,
        spin: 7,
        pop: 0,
      });
      K.cracks('roca', 0.96, 2);
    },
  ),
  'salt-cure': ofPieces(
    1.9,
    1375,
    [
      [0.1, 'typeRock'],
      [0.6, 'impact'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.35);
      K.rain('gema', 'luz', { t0: 0.15, t1: 1, n: 26, r: 8, spin: 6, W: 110 });
      for (let i = 0; i < 9; i++)
        K.gl(
          'gema',
          D.x + (rnd(i) - 0.5) * 90,
          D.y + (rnd(i + 5) - 0.5) * 90,
          14 * out(span(t, 0.7 + i * 0.04, 0.95 + i * 0.04)) * (1 - span(t, 1.5, 1.75)),
          i,
          'luz',
        );
      K.tint('D', 'luz', 0.5, 0.8, 1.8, 4);
      K.blink(1.1, 1.6, 3);
    },
  ),
  'stone-axe': ofPieces(
    1.8,
    1238,
    [
      [0.1, 'typeRock'],
      [0.72, 'heavyBlow'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.45);
      X.R(0.66, { arc: 46, in: 0.4 });
      const u = inn(span(t, 0.5, 0.72));
      if (t > 0.3 && t < 1) {
        K.gl('hueso', D.x - z * 40, D.y - 80 + 70 * u, 34, mix(-1.2, 0.8, u) * z, 'lodo');
        K.gl('piedra', D.x - z * 6 - z * 30 * (1 - u), D.y - 110 + 100 * u, 30, u * 2, 'roca');
      }
      K.hit(0.72, 'roca', { star: 66, n: 16, ring: 80, shake: 10 });
      K.spikes('cristal', 'roca', { t0: 0.85, n: 6, h: 24, W: 140, len: 0.8 });
    },
  ),
  'tar-shot': ofPieces(
    1.8,
    933,
    [
      [0.1, 'typeRock'],
      [1, 'statFall'],
    ],
    () => {
      K.dk(0.35);
      K.jet('oscuro', { t0: 0.15, t1: 0.8, r0: 7, r1: 20, spr: 50, arc: 60, n: 40 });
      K.tint('D', 'oscuro', 0.8, 0.7, 1.7, 1);
      K.rain('gota', 'oscuro', { t0: 0.8, t1: 1.4, n: 9, r: 8, slant: 0, h: 0 });
      X.down(1, 'aural', 1, 1.7);
      K.icon('gota', 'lucha', 1.05, 1.7, { r: 12, dx: 36, dy: -60 });
    },
  ),
  'meteor-beam:1': charging(
    'oro',
    1.5,
    [
      [0.03, 'typeRock'],
      [0.15, 'charge'],
    ],
    stars,
  ),
  'meteor-beam:wait': charged('oro', stars),
  'rock-wrecker:2': resting('roca'),
  'salt-cure:n': holding(
    [
      [0.03, 'typeRock'],
      [0.35, 'damage'],
    ],
    () => {
      K.rise('gema', 'luz', { w: 'D', t0: 0, t1: 1.05, n: 12, r: 7, life: 0.45 });
      K.tint('D', 'luz', 0.5, 0.2, 0.9, 4);
    },
  ),
};
MOVES['meteor-beam:2'] = unleashed(MOVES['meteor-beam'], 0.7, [
  [0.05, 'typeRock'],
  [0.95, 'explosion'],
]);

export default MOVES;
