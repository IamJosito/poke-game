import type { SceneryId } from '../../../sound/field-sounds';
import type { Figure } from './figures';
import type { Frame, Scenery } from './frame';
import { mix, rnd, TAU } from './maths';
import { LIGHTS, Material } from './palettes';
import { K, ofScenery } from './pieces';

const { gl, light, ln, pf } = K;
type Point = [x: number, y: number];

/** A line of [n] points */
const line = (n: number, at: (k: number) => Point): Point[] =>
  Array.from({ length: n }, (_, k) => at(k));

/** A colour over the whole scene for as long as it lasts, unlike that of `pieces.ts` */
function wash(s: Frame, p: Material, a: number): void {
  s.wash = [LIGHTS[p], a];
}

const dim = (s: Frame, q: number): void => void (s.dim = Math.max(s.dim, q));

/** Clouds that go by behind everything */
function sky(t: number, p: Material, n: number, y: number, R: number, e: number): void {
  for (let i = 0; i < n; i++)
    pf((((i / n) * 600 + t * 7) % 600) - 40, mix(-50, y + (i % 3) * 8, e), R, e, p, 1);
}

/** What falls: [n] lines or figures that go [sl] units to a side, [sp] times a second */
function drops(
  t: number,
  p: Material,
  n: number,
  w: number,
  sl: number,
  sp: number,
  e: number,
  k?: Figure,
  sz = 0,
): void {
  for (let i = 0; i < n * e; i++) {
    const u = (t * sp + rnd(i)) % 1,
      x = rnd(i + 40) * 640 - 60,
      y = u * 262 - 16;
    if (k)
      gl(
        k,
        x + sl * u + Math.sin(u * 7 + i) * 8,
        y,
        sz * (0.6 + 0.6 * rnd(i + 9)),
        t * 1.4 + i,
        p,
        0.9,
        i % 2,
      );
    else
      ln(
        [
          [x + sl * u, y],
          [x + sl * u - sl * 0.09, y - 22],
        ],
        w,
        p,
        0.85,
        i % 2,
      );
  }
}

/** The edge a room has all around the scene */
function edges(p: Material, e: number): void {
  for (const x of [5, 507])
    ln(
      [
        [x, 5],
        [x, 233],
      ],
      4,
      p,
      e,
    );
  for (const y of [5, 233])
    ln(
      [
        [5, y],
        [507, y],
      ],
      4,
      p,
      e,
    );
}

/** Where each of the 26 figures that cover the scene of a room goes */
const tiles = (at: (x: number, y: number, i: number) => void): void => {
  for (let i = 0; i < 26; i++) {
    const row = Math.floor(i / 7);
    at((i % 7) * 86 - 20 + (row % 2) * 43, 20 + row * 62, i);
  }
};

/** The weathers, the terrains and the rooms, on the scene of the design. They go on for as long as asked */
export const SCENERIES: Record<SceneryId, Scenery> = {
  rain: ofScenery([[0.1, 'typeWater']], (e, t, s) => {
    sky(t, 'oscuro', 10, 8, 32, e);
    drops(t, 'agua', 70, 1.6, 44, 2.1, e);
    for (let i = 0; i < 12 * e; i++) {
      const u = (t * 1.7 + rnd(i)) % 1,
        x = rnd(i + 3) * 512,
        y = 140 + rnd(i + 8) * 90;
      ln(
        [
          [x - 7 * u, y],
          [x + 7 * u, y],
        ],
        1.5,
        'agua',
        1 - u,
        1,
      );
    }
    wash(s, 'agua', 0.13 * e);
    dim(s, 0.42 * e);
  }),
  heavyRain: ofScenery(
    [
      [0.1, 'typeWater'],
      [0.35, 'quake'],
    ],
    (e, t, s) => {
      sky(t, 'oscuro', 14, 14, 38, e);
      drops(t, 'agua', 150, 2.2, 96, 2.9, e);
      drops(t, 'aural', 40, 1.4, 96, 3.3, e);
      wash(s, 'agua', 0.24 * e);
      dim(s, 0.62 * e);
      for (let i = 0; i < 26; i++)
        ln(
          line(2, (k) => [i * 21 + k * 21 - 10, 226 + Math.sin(t * 5 + (i + k) * 0.9) * 4]),
          9,
          'agua',
          0.8 * e,
        );
    },
  ),
  sun: ofScenery([[0.1, 'typeFire']], (e, t, s) => {
    s.front.sun.push([452, mix(-60, 34, e), 20 + 1.5 * Math.sin(t * 2.4), e, t * 0.4]);
    for (let i = 0; i < 5; i++)
      ln(
        [
          [452, 34],
          [452 - 460 * Math.cos(0.35 + i * 0.17), 34 + 460 * Math.sin(0.35 + i * 0.17)],
        ],
        9,
        'oro',
        e * (0.1 + 0.06 * Math.sin(t * 1.5 + i)),
        1,
      );
    light(452, 34, 200, '255,215,110', 0.5 * e);
    wash(s, 'oro', 0.13 * e);
  }),
  extremeSun: ofScenery(
    [
      [0.1, 'typeFire'],
      [0.3, 'explosion'],
    ],
    (e, t, s) => {
      s.front.sun.push([452, mix(-70, 40, e), 34 + 2 * Math.sin(t * 3), e, t * 0.6]);
      for (let i = 0; i < 8; i++)
        ln(
          [
            [452, 40],
            [452 - 520 * Math.cos(0.15 + i * 0.15), 40 + 520 * Math.sin(0.15 + i * 0.15)],
          ],
          13,
          i % 2 ? 'oro' : 'lucha',
          e * (0.16 + 0.08 * Math.sin(t * 2 + i)),
          1,
        );
      light(452, 40, 300, '255,170,70', 0.8 * e);
      wash(s, 'lucha', 0.24 * e);
      s.wobble = Math.max(s.wobble, 1.2 * e);
      for (let i = 0; i < 16 * e; i++) {
        const u = (t * 0.7 + rnd(i)) % 1;
        s.front.spark.push([rnd(i + 4) * 512, 236 - u * 110, 2.8 * Math.sin(Math.PI * u), 'f']);
      }
    },
  ),
  sandstorm: ofScenery(
    [
      [0.1, 'typeGround'],
      [0.2, 'typeFlying'],
    ],
    (e, t, s) => {
      for (let i = 0; i < 9; i++) {
        const u = (t * 1.1 + rnd(i)) % 1;
        ln(
          line(13, (k) => [mix(-160, 560, u) + k * 13, 20 + i * 25 + Math.sin(k * 0.7 + i) * 7]),
          3,
          'arena',
          0.75 * e,
          i % 2,
        );
      }
      for (let i = 0; i < 90 * e; i++) {
        const u = (t * 1.7 + rnd(i)) % 1;
        gl(
          'bola',
          mix(-20, 540, u),
          rnd(i + 5) * 238 + Math.sin(u * 9 + i) * 9,
          1.6 + 2.6 * rnd(i + 7),
          0,
          'arena',
          0.9,
          i % 2,
        );
      }
      wash(s, 'arena', 0.27 * e);
    },
  ),
  snow: ofScenery([[0.1, 'typeIce']], (e, t, s) => {
    sky(t, 'viento', 9, 6, 30, e);
    drops(t, 'hielo', 34, 0, 26, 0.42, e, 'copo', 7);
    drops(t, 'viento', 46, 0, 40, 0.56, e, 'bola', 3);
    wash(s, 'viento', 0.16 * e);
    for (let i = 0; i < 24; i++) pf(i * 23, 238 - rnd(i) * 5, 10 * e, e, 'viento');
  }),
  // As the snow, with stones of ice that fall fast. It is not in the design
  hail: ofScenery([[0.1, 'typeIce']], (e, t, s) => {
    sky(t, 'viento', 9, 6, 30, e);
    drops(t, 'hielo', 40, 0, 34, 1.5, e, 'cristal', 7);
    drops(t, 'viento', 40, 1.6, 30, 1.9, e);
    wash(s, 'hielo', 0.14 * e);
    dim(s, 0.2 * e);
    for (let i = 0; i < 24; i++) pf(i * 23, 238 - rnd(i) * 5, 8 * e, e, 'hielo');
  }),
  strongWinds: ofScenery(
    [
      [0.1, 'typeFlying'],
      [0.3, 'typeDragon'],
    ],
    (e, t, s) => {
      for (let i = 0; i < 11; i++) {
        const u = (t * 1.3 + rnd(i)) % 1;
        ln(
          line(17, (k) => [
            mix(-260, 560, u) + k * 15,
            14 + i * 21 + Math.sin(k * 0.55 + t * 5 + i) * 11,
          ]),
          4,
          i % 3 ? 'viento' : 'dragon',
          0.8 * e,
          i % 2,
        );
      }
      for (let i = 0; i < 12 * e; i++) {
        const u = (t * 1.5 + rnd(i + 30)) % 1;
        gl(
          'hoja',
          mix(-20, 540, u),
          rnd(i + 5) * 220 + Math.sin(u * 14 + i) * 14,
          6,
          t * 9 + i,
          'planta',
          1,
          i % 2,
        );
      }
      wash(s, 'dragon', 0.13 * e);
    },
  ),
  electric: ofScenery([[0.1, 'typeElectric']], (e, t, s) => {
    for (let i = 0; i < 4; i++) {
      const y = 138 + i * 27;
      ln(
        line(23, (k) => [k * 24 - 8, y + (rnd(k + i * 30 + Math.floor(t * 7) * 5) - 0.5) * 9]),
        2,
        'elec',
        0.6 * e,
        1,
      );
    }
    for (let i = 0; i < 16; i++) {
      const u = (t * 0.8 + rnd(i)) % 1;
      gl(
        'chispa',
        rnd(i + 6) * 512,
        232 - rnd(i + 9) * 90 - u * 34,
        6 * Math.sin(Math.PI * u) * e,
        0,
        'elec',
        1,
        i % 2,
      );
    }
    wash(s, 'elec', 0.11 * e);
  }),
  grassy: ofScenery([[0.1, 'typeGrass']], (e, t, s) => {
    for (let i = 0; i < 46; i++) {
      const y = 132 + rnd(i + 70) * 102;
      gl(
        'hoja',
        rnd(i) * 512,
        y - 7 * e,
        (7 + 4 * rnd(i + 3)) * e,
        Math.sin(t * 2.2 + rnd(i) * 9) * 0.3,
        'planta',
        1,
        1,
      );
    }
    for (let i = 0; i < 7; i++)
      gl('flor', 34 + i * 72, 150 + rnd(i) * 74, 6 * e, 0, i % 2 ? 'hada' : 'oro', 1, 1);
    for (let i = 0; i < 9; i++) {
      const u = (t * 0.4 + rnd(i)) % 1;
      gl('brillo', rnd(i + 2) * 512, 230 - u * 100, 4 * Math.sin(Math.PI * u) * e, 0, 'cura');
    }
    wash(s, 'cura', 0.1 * e);
  }),
  misty: ofScenery([[0.1, 'typeFairy']], (e, t, s) => {
    for (let i = 0; i < 17; i++) {
      const x = ((i * 37 + t * (10 + (i % 4) * 4)) % 600) - 44;
      pf(x, 146 + ((i * 53) % 88), 20 + 9 * rnd(i), 0.8 * e, i % 3 ? 'hada' : 'rosa', i % 2);
    }
    for (let i = 0; i < 12; i++) {
      const u = (t * 0.5 + rnd(i)) % 1;
      gl('brillo', rnd(i + 2) * 512, 232 - u * 90, 5 * Math.sin(Math.PI * u) * e, 0, 'hada');
    }
    wash(s, 'hada', 0.12 * e);
  }),
  psychic: ofScenery([[0.1, 'typePsychic']], (e, t, s) => {
    for (let i = 0; i < 6; i++) {
      const u = (t * 0.28 + i / 6) % 1;
      ln(
        line(33, (k) => [
          256 + Math.cos((k / 32) * TAU) * 330 * u,
          190 + Math.sin((k / 32) * TAU) * 62 * u,
        ]),
        2.6,
        i % 2 ? 'psi' : 'rosa',
        Math.sin(Math.PI * u) * e,
        1,
      );
    }
    for (let i = 0; i < 10; i++) {
      const u = (t * 0.45 + rnd(i)) % 1;
      gl(
        'gema',
        rnd(i + 2) * 512,
        230 - u * 80,
        5 * Math.sin(Math.PI * u) * e,
        t * 2 + i,
        'psi',
        0.9,
        i % 2,
      );
    }
    wash(s, 'psi', 0.12 * e);
    s.wobble = Math.max(s.wobble, 0.9 * e);
  }),
  'trick-room': ofScenery(
    [
      [0.1, 'typePsychic'],
      [0.35, 'daze'],
    ],
    (e, t, s) => {
      for (let i = 0; i < 9; i++) {
        const w = ((i + t * 0.5) % 9) / 8;
        ln(
          [
            [mix(256, 512 * w, 0.35), 132],
            [900 * w - 194, 240],
          ],
          2.2,
          'psi',
          0.7 * e,
          1,
        );
      }
      for (let i = 0; i < 5; i++)
        ln(
          [
            [0, 132 + i * i * 6],
            [512, 132 + i * i * 6],
          ],
          2.2,
          'psi',
          0.7 * e,
          1,
        );
      edges('rosa', e);
      wash(s, 'psi', 0.12 * e);
      s.wobble = Math.max(s.wobble, 0.7 * e);
    },
  ),
  'wonder-room': ofScenery(
    [
      [0.1, 'typePsychic'],
      [0.35, 'barrier'],
    ],
    (e, t, s) => {
      tiles((x, y, i) =>
        gl(
          'escudo',
          x,
          y,
          13 * e,
          Math.sin(t + i) * 0.3,
          i % 2 ? 'aural' : 'dragon',
          0.4 + 0.3 * Math.sin(t * 2 + i),
          1,
        ),
      );
      edges('aural', e);
      wash(s, 'aural', 0.1 * e);
    },
  ),
  'magic-room': ofScenery(
    [
      [0.1, 'typeFairy'],
      [0.35, 'barrier'],
    ],
    (e, t, s) => {
      tiles((x, y, i) =>
        gl('hexa', x, y, (17 + 2 * Math.sin(t * 2 + i)) * e, 0, i % 2 ? 'rosa' : 'psi', 0.45, 1),
      );
      edges('rosa', e);
      wash(s, 'rosa', 0.1 * e);
    },
  ),
  gravity: ofScenery(
    [
      [0.1, 'quake'],
      [0.3, 'statFall'],
    ],
    (e, t, s) => {
      for (let i = 0; i < 30; i++) {
        const u = (t * 1.5 + rnd(i)) % 1,
          x = rnd(i + 4) * 512;
        ln(
          [
            [x, u * 250 - 40],
            [x, u * 250 - 14],
          ],
          2.4,
          'psi',
          0.7 * e * Math.sin(Math.PI * u),
          i % 2,
        );
      }
      for (let i = 0; i < 4; i++)
        ln(
          [
            [0, 150 + i * 26],
            [512, 150 + i * 26],
          ],
          2,
          'sombra',
          0.6 * e,
          1,
        );
      wash(s, 'sombra', 0.18 * e);
    },
  ),
};
