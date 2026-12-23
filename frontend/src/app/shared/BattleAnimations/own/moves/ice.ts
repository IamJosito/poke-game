import { OwnMove } from '../frame';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';

const MOVES: Record<string, OwnMove> = {
  'aurora-beam': ofPieces(
    1.8,
    341,
    [
      [0, 'charge'],
      [0.4, 'typeIce'],
      [1.25, 'impact'],
    ],
    () => {
      K.dk(0.55);
      K.gather('hielo', 0.05, 0.4, { w: 'M', R: 60 });
      (['aural', 'cura', 'rosa'] as const).forEach((c, i) =>
        K.beam(c, 0.4 + i * 0.05, 1.3, { w: 7, tw: 0, amp: 13, f: 9 + i * 3, wave: 2 + i * 0.5 }),
      );
      K.rings('rosa', { w: 'D', t0: 0.7, n: 3 });
      K.hit(1.25, 'hielo', { R: 80, star: 40 });
    },
  ),
  blizzard: ofPieces(
    2.5,
    385,
    [
      [0.05, 'typeIce'],
      [1.55, 'explosion'],
    ],
    () => {
      K.dk(0.4);
      K.wash('hielo', 0.3, 0.15, 2.4);
      K.winds('viento', { n: 14, t0: 0.1, t1: 2.2, w: 4, amp: 12, len: 0.4 });
      for (const k of [0, 1, 2])
        K.rain(k ? 'copo' : 'bola', k === 2 ? 'viento' : 'hielo', {
          w: 'all',
          n: 46,
          t0: 0.05 + k * 0.1,
          t1: 2,
          r: k ? 8 : 4,
          slant: 300,
          fl: 0.5,
          spin: 5,
          pop: 0,
        });
      K.quake(0.5, 2.1, 4);
      K.blink(0.6, 2, 11);
      K.spikes('cristal', 'hielo', { t0: 1.5, n: 9, h: 34, W: 130 });
      K.tint('D', 'hielo', 0.6, 1.3, 2.4, 3);
      K.hit(1.55, 'hielo', { R: 140, n: 22, ring: 130, flash: 0.5, shake: 8 });
    },
  ),
  'freeze-dry': ofPieces(
    1.8,
    584,
    [
      [0.1, 'typeIce'],
      [1.42, 'impact'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.5);
      K.jet('hielo', { t0: 0.15, t1: 0.6, r0: 3, r1: 8, spr: 60, n: 26, arc: 0 });
      K.drain('agua', { from: 'D', to: [D.x, D.y - 110], n: 12, t0: 0.5, t1: 0.9, r: 6, arc: 20 });
      K.tint('D', 'hielo', 0.85, 0.6, 1.6, 4);
      [0, 1, 2, 3].forEach((i) => {
        const u = K.env(0.7 + i * 0.06, 1.45);
        K.gl('copo', D.x + [-40, 36, -20, 26][i], D.y + [-26, -14, 26, 30][i], 15 * u, i, 'hielo');
      });
      K.hit(1.42, 'hielo', { star: 60, R: 100, n: 0, sp: 34, flash: 0.4 });
    },
  ),
  haze: ofPieces(2, 535, [[0.05, 'typeIce']], (_t, s) => {
    K.dk(0.45);
    K.clouds('oscuro', {
      w: 'C',
      n: 30,
      t0: 0.05,
      t1: 1.95,
      W: s.w + 48,
      H: (170 * s.h) / 238,
      r: 38,
      from: 'A',
    });
    K.wash('oscuro', 0.22, 0.3, 1.9);
    K.rings('hielo', { w: 'A', t0: 0.9, n: 1, R0: 90, R1: 20 });
    K.rings('hielo', { w: 'D', t0: 0.9, n: 1, R0: 90, R1: 20 });
  }),
  'ice-beam': ofPieces(
    1.9,
    796,
    [
      [0, 'charge'],
      [0.42, 'typeIce'],
      [0.76, 'volley'],
      [0.91, 'volley'],
      [1.5, 'impact'],
    ],
    () => {
      K.dk(0.55);
      K.gather('hielo', 0.05, 0.42, { w: 'M', R: 60, k: 'copo', r: 6 });
      K.beam('hielo', 0.42, 1.25, { w: 11, jag: 9, over: 10 });
      K.shots('cristal', 'hielo', {
        n: 12,
        t0: 0.5,
        gap: 0.05,
        fl: 0.26,
        r: 7,
        spr: 60,
        arc: 0,
        pop: 0.5,
      });
      K.spikes('cristal', 'hielo', { t0: 0.8, n: 7, h: 40, W: 90, len: 0.8 });
      K.tint('D', 'hielo', 0.6, 0.75, 1.65, 3);
      K.hit(1.5, 'hielo', { n: 0, star: 40, ring: 60, sp: 26 });
    },
  ),
  'ice-fang': ofPieces(
    1.6,
    933,
    [
      [0.1, 'typeIce'],
      [0.52, 'bite'],
    ],
    () => {
      K.dk(0.45);
      K.run(0.08, 0.34, 1.05, 1.4, { gap: 80 });
      K.jaws('hielo', 0.16, 0.52, { r: 44 });
      K.hit(0.52, 'hielo', { R: 60, n: 6, sp: 22 });
      K.spikes('cristal', 'hielo', { t0: 0.56, n: 5, h: 32, W: 70, len: 0.6 });
      K.tint('D', 'hielo', 0.5, 0.55, 1.3, 3);
    },
  ),
  'ice-punch': ofPieces(
    1.6,
    1101,
    [
      [0.1, 'typeIce'],
      [0.52, 'punch'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.45);
      K.run(0.14, 0.4, 1, 1.35, { gap: 76 });
      K.strike('puno', 'hielo', 0.32, 0.52, { r: 26, dist: 90 });
      K.hit(0.52, 'hielo', { R: 90, flash: 0.35, shake: 7, star: 56, n: 8 });
      for (let i = 0; i < 8; i++) {
        const u = out(span(t, 0.53, 0.64)) * (1 - span(t, 1, 1.15)),
          q = (i / 8) * TAU;
        K.gl(
          'cristal',
          D.x + Math.cos(q) * 40 * u,
          D.y + Math.sin(q) * 36 * u,
          19 * u,
          q + 1.57,
          'hielo',
          1,
          i % 2,
        );
      }
    },
  ),
  'ice-shard': ofPieces(
    1.2,
    1238,
    [
      [0.1, 'typeIce'],
      [0.4, 'volley'],
    ],
    (t, _s, A) => {
      K.dk(0.25);
      const u = span(t, 0.05, 0.24);
      for (let i = 0; i < 3; i++)
        if (t < 0.26)
          K.gl(
            'cristal',
            A.mx + (i - 1) * 16,
            A.my - 30 + Math.abs(i - 1) * 9,
            10 * u,
            1.2,
            'hielo',
          );
      K.shots('cristal', 'hielo', {
        n: 3,
        t0: 0.24,
        gap: 0.05,
        fl: 0.16,
        arc: 0,
        r: 13,
        spr: 36,
        tail: 4,
      });
    },
  ),
  'icicle-crash': ofPieces(
    1.9,
    1468,
    [
      [0.1, 'typeIce'],
      [0.72, 'impact'],
      [0.92, 'impact'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.45);
      for (let i = 0; i < 4; i++) {
        const g = span(t, 0.1 + i * 0.04, 0.4),
          f = inn(span(t, 0.5 + i * 0.1, 0.72 + i * 0.1)),
          X = D.x + [-34, 30, -6, 12][i];
        if (f < 1) K.gl('colmillo', X, mix(20, D.y + 10, f), 26 * g, 0, 'hielo');
        K.hit(0.72 + i * 0.1, 'hielo', {
          w: [X, D.y + 16],
          n: 6,
          R: 60,
          star: 34,
          ring: 50,
          sp: 12,
          shake: 6,
        });
      }
      K.blink(0.72, 1.4, 6);
      K.spikes('cristal', 'hielo', { t0: 1, n: 5, h: 22, W: 100, len: 0.6 });
    },
  ),
  'icicle-spear': ofPieces(
    1.7,
    1605,
    [
      [0.1, 'typeIce'],
      [0.42, 'volley'],
      [0.61, 'volley'],
      [0.8, 'volley'],
      [0.99, 'volley'],
      [1.18, 'volley'],
    ],
    () => {
      K.dk(0.3);
      K.shots('aguja', 'hielo', {
        n: 5,
        t0: 0.18,
        gap: 0.19,
        fl: 0.24,
        arc: 6,
        r: 24,
        spr: 40,
        tail: 3,
      });
    },
  ),
  'icy-wind': ofPieces(
    1.8,
    1618,
    [
      [0.15, 'typeIce'],
      [0.6, 'typeFlying'],
      [0.7, 'impact'],
    ],
    () => {
      K.dk(0.3);
      K.winds('viento', { n: 8, t0: 0.15, t1: 1.4, w: 3 });
      K.jet('hielo', { k: 'copo', t0: 0.2, t1: 1.1, r0: 4, r1: 9, spr: 110, n: 26, arc: 0 });
      K.tint('D', 'hielo', 0.45, 0.7, 1.7, 3);
      K.sway(0.7, 1.5, 3, 30, 'D');
      K.icon('flecha', 'hielo', 1.15, 1.75, { q: Math.PI, r: 13, dy: -54 });
    },
  ),
  mist: ofPieces(2, 1631, [[0.1, 'typeIce']], () => {
    K.dk(0.05);
    K.clouds('viento', { w: 'A', n: 18, t0: 0.1, t1: 1.95, W: 190, H: 90, r: 22 });
    K.orbit('brillo', 'hielo', { n: 6, R: 80, r: 7, t0: 0.4 });
    K.rings('viento', { t0: 0.5, n: 2, R1: 100, len: 0.8 });
  }),
  'powder-snow': ofPieces(
    1.6,
    1985,
    [
      [0.1, 'typeIce'],
      [0.75, 'impact'],
    ],
    () => {
      K.dk(0.2);
      K.jet('viento', { k: 'bola', t0: 0.15, t1: 1, r0: 2, r1: 6, spr: 70, n: 50, arc: 22 });
      K.jet('hielo', { k: 'copo', t0: 0.2, t1: 0.9, r0: 3, r1: 7, spr: 80, n: 12, arc: 26 });
      K.hit(0.75, 'hielo', { n: 0, star: 0, ring: 50, push: 5 });
      K.clouds('viento', { t0: 0.7, t1: 1.5, n: 6, r: 11, W: 90, H: 40 });
    },
  ),
  'sheer-cold': ofPieces(
    2.6,
    2091,
    [
      [0.1, 'typeIce'],
      [1.75, 'explosion'],
    ],
    (t, s, _A, D) => {
      K.dk(0.85);
      K.wash('aural', 0.24, 0.1, 2.4);
      K.rings('hielo', { w: 'D', t0: 0.15, n: 5, gap: 0.2, R0: 190, R1: 30, len: 0.7 });
      for (let i = 0; i < 12; i++) {
        const q = (i / 12) * TAU,
          e = span(t, 0.4 + i * 0.05, 0.9 + i * 0.05) * (1 - span(t, 1.72, 1.8));
        K.gl(
          'cristal',
          D.x + Math.cos(q) * 54,
          D.y + 8 + Math.sin(q) * 44,
          34 * e,
          q + 1.57,
          'hielo',
          1,
          Math.sin(q) < 0,
        );
      }
      K.tint('D', 'hielo', 0.95, 1, 1.85, 4);
      if (t > 0.9 && t < 1.75) s.d.x = 0;
      K.flash(1.74, 0.85);
      K.hit(1.75, 'hielo', {
        len: 0.6,
        star: 100,
        ring: 170,
        R: 170,
        n: 20,
        sp: 60,
        flash: 0,
        shake: 11,
        size: 14,
      });
      K.shots('cristal', 'hielo', {
        w: 'D',
        n: 16,
        t0: 1.76,
        gap: 0.005,
        fl: 0.6,
        spr: 330,
        arc: 40,
        r: 12,
        spin: 6,
        pop: 0,
      });
    },
  ),
  snowscape: ofPieces(2.3, 2197, [[0.1, 'typeIce']], (t, s) => {
    K.dk(0.2);
    K.hop(0.08, 0.3);
    K.hop(0.34, 0.56);
    K.wash('viento', 0.22, 0.5, 2.2);
    for (let i = 0; i < 9; i++) {
      const u = out(span(t, 0.2 + i * 0.04, 0.7 + i * 0.04));
      K.pf(
        (i * s.w) / 8,
        mix(-40, 10 + (i % 3) * 8, u),
        34,
        u * (1 - span(t, 2, 2.3)),
        'viento',
        1,
      );
    }
    for (const k of [0, 1])
      K.rain('copo', k ? 'hielo' : 'viento', {
        w: 'all',
        n: 34,
        t0: 0.5,
        t1: 1.7,
        r: k ? 6 : 9,
        slant: 30,
        fl: 0.9,
        spin: 2,
        pop: 0,
      });
    for (let i = 0; i < 24; i++) {
      const u = span(t, 0.9 + rnd(i) * 0.5, 1.5) * (1 - span(t, 2.05, 2.3));
      K.pf((i * 22 * s.w) / 512, s.h - 2 - rnd(i) * 8, 16, u, 'viento', 0);
    }
  }),
};

export default MOVES;
