import type { Fighter, Frame, OwnMove } from './frame';
import { inn, mix, rnd, soft, span, TAU } from './maths';
import type { Material } from './palettes';
import { K, ofPieces } from './pieces';

const {
  aura,
  blinkA,
  clouds,
  crackle,
  cuts,
  dk,
  drain,
  env,
  flames,
  gl,
  heal,
  hit,
  hop,
  icon,
  ln,
  lz,
  orbit,
  pf,
  pos,
  rain,
  rings,
  rise,
  size,
  sparks,
  sway,
  tint,
  tornado,
  wall,
  winds,
} = K;

/** The zetas of who sleeps */
function zetas(t: number, A: Fighter, n: number): void {
  for (let i = 0; i < n; i++) {
    const u = (t - 0.25 - i * 0.35) / 0.8;
    if (u > 0 && u < 1)
      gl(
        'zeta',
        A.x + 28 + u * 34,
        A.y - 50 - u * 60,
        7 + 8 * u,
        0.2 * Math.sin(t * 3 + i),
        'aural',
        1 - u * 0.7,
      );
  }
}

function ice(A: Fighter, e: number): void {
  for (let i = 0; i < 9; i++) {
    const q = (i / 9) * TAU + 0.3;
    gl(
      'cristal',
      A.x + Math.cos(q) * 44,
      A.y + 10 + Math.sin(q) * 40,
      27 * e,
      q + 1.57,
      'hielo',
      0.8,
      Math.sin(q) < 0,
    );
  }
}

function arrows(t: number, A: Fighter, n: number, dir: 1 | -1, p: Material, k = 1): void {
  for (let i = 0; i < n; i++) {
    const u = (t - 0.03 - (i % 4) * 0.08 - (i > 3 ? 0.3 : 0)) / 0.6;
    if (u > 0 && u < 1)
      gl(
        'flecha',
        A.x + ((i * 37) % 90) - 45,
        A.foot - 10 - (dir > 0 ? u : 1 - u) * A.h * 1.05,
        14 * k * Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.08)),
        dir > 0 ? 0 : Math.PI,
        p,
        1,
        i % 3 === 0,
      );
  }
  lz('A', p, 110, env(0.03, 0.8 * k));
}

/** The Pokémon trembles where it is, as with an electric shock */
function shudder(t: number, s: Frame, until: number, much: number): void {
  if (t < until) s.a.x += Math.floor(t * 14) % 2 ? much : -much;
}

/** The doll of a Substitute, in front of who is behind it; `k` is its size, from 0 to 1 */
function doll(x: number, foot: number, k: number): void {
  gl('bola', x, foot - 26, 27 * k, 0, 'cura');
  gl('bola', x, foot - 66, 24 * k, 0, 'cura');
}

function dollFace(x: number, foot: number, k: number): void {
  for (const side of [-1, 1]) {
    gl('semilla', x + side * 15, foot - 92, 10 * k, side * 0.3, 'cura', 1, 1);
    gl('bola', x + side * 9, foot - 68, 3.5 * k, 0, 'oscuro');
  }
}

/** A hit stopped by what is in front of the attacker */
function hitWall(p: Material): void {
  const [x, y] = pos('A'),
    d = Math.sign(pos('D')[0] - x);
  hit(0.18, p, { w: [x + d * 62, y - 14], n: 0, star: 40, ring: 70, sp: 18, shake: 3 });
}

function caltrops(A: Fighter, p: Material): void {
  for (let i = 0; i < 8; i++)
    gl('pua', A.x + (i - 3.5) * 24, A.foot - 2 + (i % 2) * 5, 10 * env(-0.2, 0.95), 0, p);
}

/**
 * What happens in a battle besides the moves: statuses, stats, HP and how a blow was. All of them
 * happen to the attacker but those of a blow, whose defender is the one hit, and breaking a barrier,
 * which is the one of the defender
 */
export const EFFECTS = {
  // A status, when it is caught
  'start:burn': ofPieces(
    1.3,
    3311,
    [
      [0, 'typeFire'],
      [0.2, 'damage'],
    ],
    (t, _s, A) => {
      dk(0.25);
      flames(A.x, A.foot, A.h * 0.95, A.h * 1.15, 34, 14, env(0.05, 1.1, 0.15, 0.3), 5);
      lz('A', 'n', 120, env(0.05, 1.1));
      blinkA(0.2, 0.7);
    },
  ),
  'start:poison': ofPieces(
    1.3,
    3541,
    [
      [0, 'typePoison'],
      [0.25, 'damage'],
    ],
    () => {
      dk(0.25);
      rise('burbuja', 'veneno', { t0: 0.02, t1: 1.2, n: 16, r: 9, h: 110 });
      tint('A', 'veneno', 0.55, 0.1, 1.2);
      blinkA(0.25, 0.7);
    },
  ),
  'start:bad-poison': ofPieces(
    1.6,
    3523,
    [
      [0, 'typePoison'],
      [0.4, 'curse'],
    ],
    () => {
      dk(0.5);
      rise('burbuja', 'veneno', { t0: 0.02, t1: 1.4, n: 26, r: 11, h: 130 });
      tint('A', 'veneno', 0.75, 0.1, 1.5);
      icon('calavera', 'veneno', 0.35, 1.45, { w: 'A', r: 26, dy: -16, mode: 'beat' });
      rings('veneno', { t0: 0.4, n: 2, gap: 0.25 });
      blinkA(0.25, 0.8);
    },
  ),
  'start:paralysis': ofPieces(1.3, 3815, [[0, 'typeElectric']], (t, s) => {
    dk(0.4);
    crackle(0.03, 1.15, { w: 'A', n: 7, R: 52, s: 2.2 });
    tint('A', 'elec', 0.45, 0.05, 1);
    shudder(t, s, 1, 3);
    icon('rayo', 'elec', 0.3, 1.15, { w: 'A', r: 16, dy: -82 });
  }),
  'start:sleep': ofPieces(1.7, 3859, [[0.1, 'doze']], (t, s, A, _D, dir) => {
    dk(0.35);
    s.a.rot = -dir * 0.2 * env(0.1, 1.6, 0.4, 0.2);
    s.a.y += 5 * env(0.1, 1.6, 0.4, 0.2);
    zetas(t, A, 3);
    clouds('aural', { w: [A.x, A.y - 60], t0: 0.1, t1: 0.9, n: 5, W: 80, H: 20, r: 9 });
  }),
  'start:freeze': ofPieces(
    1.5,
    4058,
    [
      [0.05, 'typeIce'],
      [0.4, 'barrier'],
    ],
    (_t, _s, A) => {
      dk(0.4);
      ice(A, env(0.1, 1.4, 0.3, 0.12));
      hit(0.4, 'hielo', { w: 'A', n: 0, star: 0, ring: 90, sp: 20, shake: 3 });
      tint('A', 'hielo', 0.75, 0.1, 1.45, 3);
    },
  ),
  'start:confusion': ofPieces(1.4, 4133, [[0.05, 'daze']], (t, s) => {
    dk(0.25);
    orbit('espiral', 'oro', { n: 2, R: 42, r: 10, dy: -64, sq: 0.28, t0: 0.05, t1: 1.35 });
    orbit('estrella', 'rosa', {
      n: 3,
      R: 42,
      r: 7,
      dy: -64,
      sq: 0.28,
      t0: 0.05,
      t1: 1.35,
      spd: 5,
    });
    s.a.rot = Math.sin(t * 6) * 0.12 * env(0.05, 1.35);
    s.a.x += Math.sin(t * 6) * 6 * env(0.05, 1.35);
  }),
  'start:love': ofPieces(1.4, 4332, [[0.05, 'love']], () => {
    dk(0.1);
    rise('corazon', 'hada', { t0: 0.02, t1: 1.3, n: 13, r: 10, W: 110 });
    icon('corazon', 'rojo', 0.2, 1.3, { w: 'A', r: 20, dy: -80, mode: 'beat' });
    tint('A', 'hada', 0.35, 0.1, 1.3);
  }),

  // What it does in a turn
  'turn:burn': ofPieces(
    1,
    4376,
    [
      [0, 'typeFire'],
      [0.25, 'damage'],
    ],
    (_t, _s, A) => {
      flames(A.x, A.foot, A.h * 0.7, A.h * 0.7, 18, 10, env(0.03, 0.85, 0.1, 0.25), 9);
      blinkA(0.25, 0.7);
    },
  ),
  'turn:poison': ofPieces(
    1,
    4606,
    [
      [0, 'typePoison'],
      [0.25, 'damage'],
    ],
    () => {
      rise('burbuja', 'veneno', { t0: 0, t1: 0.95, n: 9, r: 7, h: 80, life: 0.5 });
      tint('A', 'veneno', 0.5, 0.15, 0.8);
      blinkA(0.25, 0.7);
    },
  ),
  'turn:bad-poison': ofPieces(
    1.2,
    4588,
    [
      [0, 'typePoison'],
      [0.25, 'damage'],
    ],
    () => {
      dk(0.25);
      rise('burbuja', 'veneno', { t0: 0, t1: 1.1, n: 18, r: 9, h: 110, life: 0.5 });
      tint('A', 'veneno', 0.7, 0.1, 1);
      icon('calavera', 'veneno', 0.15, 0.95, { w: 'A', r: 14, dy: -82, mode: 'beat' });
      blinkA(0.25, 0.85);
    },
  ),
  'turn:paralysis': ofPieces(1, 4880, [[0, 'typeElectric']], (t, s) => {
    crackle(0.02, 0.85, { w: 'A', n: 5, R: 48, s: 2 });
    shudder(t, s, 0.8, 2.5);
    tint('A', 'elec', 0.35, 0.05, 0.75);
  }),
  'turn:sleep': ofPieces(1.3, 4924, [[0.1, 'doze']], (t, s, A, _D, dir) => {
    dk(0.2);
    s.a.rot = -dir * 0.16 * env(0.03, 1.25);
    s.a.s *= 1 + 0.025 * Math.sin(t * 5);
    zetas(t, A, 2);
  }),
  'turn:freeze': ofPieces(
    1.1,
    5123,
    [
      [0.1, 'typeIce'],
      [0.3, 'locked'],
    ],
    (_t, _s, A) => {
      ice(A, env(0, 1.05, 0.1, 0.1));
      tint('A', 'hielo', 0.65, 0, 1.05, 3);
      sway(0.25, 0.7, 1.6, 60);
      for (let i = 0; i < 3; i++)
        gl(
          'brillo',
          A.x + [-34, 30, 4][i],
          A.y + [-30, 4, 36][i],
          9 * env(0.2 + i * 0.15, 0.6 + i * 0.15),
          0,
          'luz',
        );
    },
  ),
  'turn:confusion': ofPieces(0.9, 5198, [[0, 'daze']], (t, s) => {
    orbit('espiral', 'oro', { n: 3, R: 40, r: 9, dy: -64, sq: 0.28, t0: 0.02, t1: 0.88 });
    s.a.rot = Math.sin(t * 8) * 0.1 * env(0.02, 0.88);
  }),
  'turn:hurts-itself': ofPieces(
    1,
    5366,
    [
      [0.36, 'punch'],
      [0.4, 'damage'],
    ],
    (t, _s, A, _D, dir) => {
      const u = inn(span(t, 0.1, 0.36));
      if (t > 0.08 && t < 0.55)
        gl(
          'puno',
          A.x + dir * mix(70, 14, u),
          A.y - 10,
          17,
          0,
          'luz',
          1 - span(t, 0.42, 0.55),
          0,
          -dir,
        );
      hit(0.36, 'luz', { w: 'A', n: 4, star: 44, ring: 50, sp: 12, shake: 5 });
      blinkA(0.36, 0.8);
      orbit('estrella', 'oro', { n: 3, R: 36, r: 7, dy: -62, sq: 0.28, t0: 0.4, t1: 0.98 });
    },
  ),
  'turn:love': ofPieces(1, 5534, [[0.05, 'love']], () => {
    icon('corazon', 'hada', 0.02, 0.95, { w: 'A', r: 22, dy: -72, mode: 'beat' });
    rise('corazon', 'hada', { t0: 0, t1: 0.95, n: 6, r: 6, life: 0.5 });
    sway(0.1, 0.8, 4, 10);
  }),
  'turn:flinch': ofPieces(0.8, 5733, [[0.05, 'locked']], (t, s, _A, _D, dir) => {
    s.a.x -= dir * 10 * Math.sin(Math.PI * span(t, 0.05, 0.6));
    size('A', 0.94, 0.05, 0.6);
    icon('aviso', 'luz', 0.05, 0.65, { w: 'A', r: 15, dy: -82, mode: 'shake' });
  }),

  // And when it is over
  'cure:status': ofPieces(1.1, 5684, [[0.05, 'statusHealed']], () => {
    rings('cura', {
      w: [pos('A')[0], pos('A')[1] + 50],
      t0: 0.05,
      n: 3,
      gap: 0.14,
      sq: 0.28,
      R1: 80,
    });
    rise('brillo', 'cura', { t0: 0.05, t1: 1, n: 14, r: 8, life: 0.5 });
    tint('A', 'luz', 0.5, 0.1, 0.6, 4);
  }),
  'cure:sleep': ofPieces(
    0.9,
    5914,
    [
      [0.1, 'jump'],
      [0.2, 'statusHealed'],
    ],
    () => {
      hop(0.12, 0.42, 18);
      icon('aviso', 'oro', 0.1, 0.6, { w: 'A', r: 15, dy: -84 });
      sparks(0.12, pos('A')[0], pos('A')[1] - 50, {
        n: 12,
        R: 60,
        c: 'aural',
        ang: -1.57,
        open: 2.6,
      });
    },
  ),
  'cure:freeze': ofPieces(1.1, 6082, [[0.3, 'shatter']], (t, _s, A) => {
    ice(A, 1 - span(t, 0.28, 0.32));
    hit(0.3, 'hielo', { w: 'A', n: 0, star: 50, ring: 90, sp: 28, shake: 5 });
    for (let i = 0; i < 10; i++) {
      const u = span(t, 0.3, 0.9),
        q = (i / 10) * TAU;
      if (u > 0 && u < 1)
        gl(
          'cristal',
          A.x + Math.cos(q) * 110 * u,
          A.y + Math.sin(q) * 80 * u + 70 * u * u,
          13 * (1 - u),
          u * 5 + i,
          'hielo',
        );
    }
    rain('gota', 'agua', {
      w: 'A',
      t0: 0.4,
      t1: 0.75,
      n: 8,
      r: 5,
      h: 0,
      slant: 0,
      W: 80,
      fl: 0.25,
    });
  }),

  // Stats
  'stat:up': ofPieces(1, 6033, [[0, 'statRise']], (t, _s, A) => arrows(t, A, 4, 1, 'cura')),
  'stat:up-high': ofPieces(1.3, 6356, [[0, 'statRiseHigh']], (t, _s, A) => {
    dk(0.2);
    arrows(t, A, 7, 1, 'oro', 1.3);
    aura('oro', { t0: 0.1, t1: 1.2, n: 20, size: 10 });
  }),
  'stat:down': ofPieces(1, 6307, [[0, 'statFall']], (t, _s, A) => arrows(t, A, 4, -1, 'aural')),
  'stat:down-low': ofPieces(1.3, 6630, [[0, 'statFallLow']], (t, _s, A) => {
    dk(0.25);
    arrows(t, A, 7, -1, 'dragon', 1.3);
    tint('A', 'dragon', 0.4, 0.1, 1.1);
    sway(0.2, 0.8, 2, 40);
  }),
  'stat:limit': ofPieces(0.8, 6581, [[0.05, 'noEffect']], () => {
    rings('metal', { t0: 0.05, n: 1, R1: 60 });
    icon('cruz', 'metal', 0.08, 0.7, { w: 'A', r: 13, dy: -82 });
  }),

  // HP that comes and goes on its own
  'hp:heal': ofPieces(1.1, 6656, [[0, 'healing']], () => {
    rings('cura', { t0: 0.05, n: 2, R1: 70 });
    heal(0.05, 1.05);
  }),
  'hp:recoil': ofPieces(0.9, 6948, [[0.2, 'damage']], () => {
    hit(0.2, 'rojo', { w: 'A', n: 0, star: 30, ring: 40, sp: 14, shake: 4 });
    blinkA(0.2, 0.65);
  }),
  'hp:sandstorm': ofPieces(
    1,
    3099,
    [
      [0, 'typeFlying'],
      [0.3, 'damage'],
    ],
    () => {
      tornado('arena', { w: 'A', t0: 0, t1: 0.9, R0: 50, R1: 60, n: 34, r: 4, turns: 1.6 });
      blinkA(0.3, 0.75);
      sparks(0.3, pos('A')[0], pos('A')[1], { n: 14, R: 60, c: 'arena' });
    },
  ),
  // As that of the sand. It is not in the design
  'hp:hail': ofPieces(
    1,
    3211,
    [
      [0, 'typeIce'],
      [0.3, 'damage'],
    ],
    () => {
      rain('cristal', 'hielo', { w: 'A', t0: 0, t1: 0.7, n: 12, r: 8, W: 110, pop: 0 });
      blinkA(0.3, 0.75);
      sparks(0.3, pos('A')[0], pos('A')[1], { n: 12, R: 56, c: 'hielo' });
    },
  ),
  'hp:grassy': ofPieces(
    1.1,
    3329,
    [
      [0, 'typeGrass'],
      [0.25, 'healing'],
    ],
    () => {
      rise('hoja', 'planta', { t0: 0.02, t1: 1, n: 9, r: 7, spin: 3 });
      heal(0.2, 1.05);
    },
  ),

  // How a blow was, over that of the move
  'blow:critical': ofPieces(0.9, 7116, [[0.08, 'criticalHit']], () => {
    hit(0.08, 'oro', {
      len: 0.5,
      R: 110,
      n: 12,
      star: 86,
      ring: 120,
      sp: 30,
      shake: 10,
      flash: 0.5,
      push: 16,
    });
    cuts('oro', { t0: 0.06, n: 2, gap: 0, q: 0.8, dq: 1.55, L: 84, w: 14, c: 0 });
  }),
  'blow:super-effective': ofPieces(0.8, 7346, [[0.08, 'superEffective']], () => {
    hit(0.08, 'rojo', {
      len: 0.45,
      R: 95,
      n: 16,
      star: 68,
      ring: 100,
      sp: 22,
      shake: 8,
      push: 14,
    });
    rings('oro', { w: 'D', t0: 0.14, n: 1, R1: 120, len: 0.4 });
  }),
  'blow:normal': ofPieces(0.6, 7359, [[0.08, 'blow']], () =>
    hit(0.08, 'luz', { n: 0, star: 44, ring: 50, sp: 14, push: 10 }),
  ),
  'blow:not-very-effective': ofPieces(0.6, 7651, [[0.08, 'notVeryEffective']], () =>
    hit(0.08, 'metal', { n: 0, star: 22, ring: 30, sp: 6, push: 4, shake: 1 }),
  ),
  'blow:no-effect': ofPieces(0.8, 7726, [[0.05, 'noEffect']], () => {
    rings('metal', { w: 'D', t0: 0.05, n: 2, gap: 0.12, R1: 74 });
    tint('D', 'metal', 0.5, 0.05, 0.6, 3);
  }),
  'blow:miss': ofPieces(0.8, 7739, [[0.05, 'moveFailed']], (t, s, _A, D, dir) => {
    s.d.x += dir * 46 * Math.sin(Math.PI * span(t, 0.05, 0.6));
    winds('viento', {
      n: 2,
      t0: 0.05,
      t1: 0.5,
      w: 2,
      amp: 0,
      len: 0.25,
      y0: D.y - 30,
      y1: D.y + 40,
    });
    clouds('arena', { w: [D.x, D.foot - 4], t0: 0.1, t1: 0.7, n: 4, W: 80, H: 6, r: 8 });
  }),
  'blow:endured': ofPieces(
    1,
    7938,
    [
      [0.08, 'heavyBlow'],
      [0.3, 'statRise'],
    ],
    () => {
      hit(0.08, 'luz', { w: 'A', n: 0, star: 50, ring: 60, shake: 6 });
      sway(0.1, 0.6, 3, 60);
      icon('corazon', 'rojo', 0.25, 0.95, { w: 'A', r: 17, dy: -80, mode: 'beat' });
      aura('oro', { t0: 0.2, t1: 0.95, n: 20, size: 10 });
    },
  ),

  // The barriers, when they stop something and when they are gone
  'barrier:reflect': ofPieces(0.9, 8274, [[0.18, 'holdBack']], () => {
    wall('psi', -0.4, 0.85, { k: 'carta', rows: 2, r: 19, d: 60 });
    hitWall('psi');
  }),
  'barrier:light-screen': ofPieces(0.9, 8442, [[0.18, 'holdBack']], (_t, _s, A, _D, z) => {
    const e = env(-0.2, 0.85);
    for (let i = 0; i < 9; i++) {
      const x = A.x + z * (48 + i * 4);
      ln(
        [
          [x, A.foot - 4],
          [x, A.foot - 132],
        ],
        4.4 * e,
        i % 2 ? 'oro' : 'luz',
        0.5,
      );
    }
    hitWall('oro');
  }),
  'barrier:safeguard': ofPieces(1, 8455, [[0.05, 'barrier']], (t, _s, A) => {
    const e = env(-0.2, 0.95);
    for (let i = 0; i < 7; i++)
      ln(
        Array.from({ length: 9 }, (_, k) => [
          A.x - 66 + i * 22 + Math.sin(k * 0.8 + t * 6 + i) * 6,
          A.foot - 134 + k * 16.5,
        ]),
        7 * e,
        i % 2 ? 'aural' : 'cura',
        0.5,
        i % 2 === 1,
      );
    hit(0.2, 'aural', { w: 'A', n: 0, star: 0, ring: 100, sp: 16, shake: 0 });
  }),
  'barrier:mist': ofPieces(
    1,
    8685,
    [
      [0.05, 'typeFlying'],
      [0.42, 'holdBack'],
    ],
    () => {
      clouds('viento', { w: 'A', n: 14, t0: -0.4, t1: 0.95, W: 170, H: 80, r: 19 });
      icon('flecha', 'aural', 0.05, 0.45, { w: 'A', q: Math.PI, r: 14, dy: -84 });
      hit(0.42, 'viento', {
        w: [pos('A')[0], pos('A')[1] - 80],
        n: 0,
        star: 24,
        ring: 40,
        sp: 10,
        shake: 0,
      });
    },
  ),
  'barrier:aurora-veil': ofPieces(1, 8800, [[0.18, 'holdBack']], (t, _s, A) => {
    const e = env(-0.2, 0.95);
    for (let i = 0; i < 9; i++)
      ln(
        Array.from({ length: 9 }, (_, k) => [
          A.x - 84 + i * 21 + Math.sin(k * 0.7 + t * 6 + i) * 7,
          A.foot - 144 + k * 17,
        ]),
        8 * e,
        (['cura', 'aural', 'rosa'] as const)[i % 3],
        0.6,
        i % 2 === 1,
      );
    hitWall('aural');
  }),
  'barrier:protect': ofPieces(
    1,
    8915,
    [
      [0, 'barrier'],
      [0.15, 'holdBack'],
    ],
    (t, s, A, _D, z) => {
      const R = A.h * 0.68,
        e = 1 - span(t, 0.7, 0.95),
        q = (t - 0.15) / 0.55;
      dk(0.25);
      if (e > 0) s.front.dome.push([A.x + 4 * z, A.y + 4, R, e, q > 0 && q < 1 ? q : -1, 1, z]);
      lz('A', 'cura', 130, 0.6 * e);
      hit(0.15, 'cura', {
        w: [A.x + z * R * 0.88, A.y - z * R * 0.43],
        n: 0,
        star: 36,
        ring: 60,
        sp: 20,
        shake: 3,
      });
    },
  ),
  // The Substitute: how it stays there, how it takes a hit and how it breaks
  'substitute:stands': ofPieces(1, 9043, [], (_t, _s, A, _D, z) => {
    const x = A.x + z * 34;
    doll(x, A.foot, 1);
    dollFace(x, A.foot, 1);
  }),
  'substitute:hit': ofPieces(1, 9043, [[0.18, 'holdBack']], (t, _s, A, _D, z) => {
    const x = A.x + z * 34 - z * 14 * Math.sin(Math.PI * span(t, 0.18, 0.5));
    doll(x, A.foot, 1);
    dollFace(x, A.foot, 1);
    hit(0.18, 'luz', { w: [x + z * 20, A.foot - 50], n: 0, star: 46, ring: 60, sp: 12, shake: 3 });
  }),
  'substitute:broken': ofPieces(1.1, 9177, [[0.15, 'shatter']], (t, _s, A, _D, z) => {
    const x = A.x + z * 34,
      q = A.foot;
    if (t < 0.16) doll(x, q, 1);
    hit(0.15, 'luz', { w: [x, q - 50], n: 0, star: 60, ring: 80, sp: 14, shake: 5 });
    for (let i = 0; i < 9; i++) {
      const u = span(t, 0.15, 0.9);
      if (u > 0 && u < 1)
        pf(
          x + Math.cos(i * 0.7) * 90 * u,
          q - 50 + Math.sin(i * 0.7) * 60 * u,
          14 * (1 - u),
          1,
          i % 2 ? 'luz' : 'cura',
        );
    }
  }),
  'barrier:ends': ofPieces(0.9, 9308, [[0.1, 'shatter']], (t, _s, A, _D, z) => {
    const u = span(t, 0.1, 0.8);
    for (let i = 0; i < 14; i++)
      gl(
        'gema',
        A.x + z * (50 + 40 * u * rnd(i)),
        A.y - 60 + i * 9 + 50 * u * u,
        8 * (1 - u),
        u * 6 + i,
        i % 2 ? 'aural' : 'psi',
        1 - u,
      );
  }),
  'barrier:broken': ofPieces(1, 9445, [[0.15, 'shatter']], (t, _s, _A, D, z) => {
    hit(0.15, 'luz', { w: [D.x - z * 56, D.y], n: 0, star: 56, ring: 70, sp: 20, shake: 7 });
    for (let i = 0; i < 18; i++) {
      const u = span(t, 0.15, 0.85);
      if (u > 0 && u < 1)
        gl(
          'carta',
          D.x - z * 56 + (rnd(i) - 0.4) * 200 * u * z,
          D.y - 60 + i * 7 + 110 * u * u - 40 * u,
          10 * (1 - u * 0.6),
          u * 9 + i,
          i % 2 ? 'psi' : 'oro',
          1 - u * 0.6,
        );
    }
  }),

  // What waits for who comes out
  'hazard:spikes': ofPieces(
    1,
    9520,
    [
      [0.25, 'sting'],
      [0.3, 'damage'],
    ],
    (_t, _s, A) => {
      caltrops(A, 'metal');
      hit(0.25, 'luz', { w: [A.x, A.foot - 12], n: 0, star: 36, ring: 0, sp: 14, shake: 4 });
      hop(0.25, 0.5, 16);
      blinkA(0.25, 0.7);
    },
  ),
  'hazard:toxic-spikes': ofPieces(
    1.2,
    9750,
    [
      [0.25, 'sting'],
      [0.35, 'typePoison'],
    ],
    (_t, _s, A) => {
      caltrops(A, 'veneno');
      hit(0.25, 'veneno', {
        w: [A.x, A.foot - 12],
        n: 6,
        R: 50,
        star: 30,
        ring: 0,
        sp: 10,
        shake: 3,
      });
      hop(0.25, 0.5, 14);
      rise('burbuja', 'veneno', { t0: 0.3, t1: 1.15, n: 14, r: 8, life: 0.5 });
      tint('A', 'veneno', 0.55, 0.35, 1.1);
    },
  ),
  'hazard:absorbed': ofPieces(
    1.1,
    9887,
    [
      [0.1, 'typePoison'],
      [0.55, 'statusHealed'],
    ],
    (t, _s, A) => {
      for (let i = 0; i < 8; i++) {
        const u = soft(span(t, 0.1 + i * 0.04, 0.55 + i * 0.04));
        if (u < 1)
          gl(
            'pua',
            mix(A.x + (i - 3.5) * 24, A.x, u),
            mix(A.foot, A.y, u),
            10 * (1 - u * 0.6),
            u * 5,
            'veneno',
          );
      }
      rings('veneno', { t0: 0.55, n: 2 });
      tint('A', 'veneno', 0.4, 0.5, 1.05);
    },
  ),
  'hazard:stealth-rock': ofPieces(
    1.1,
    9962,
    [
      [0.05, 'typeRock'],
      [0.32, 'heavyBlow'],
    ],
    (t, _s, A) => {
      for (let i = 0; i < 7; i++) {
        const q = (i / 7) * TAU + 0.5,
          u = inn(span(t, 0.05 + i * 0.02, 0.3 + i * 0.02));
        if (u < 1)
          gl(
            'cristal',
            A.x + Math.cos(q) * mix(130, 20, u),
            A.y + Math.sin(q) * mix(86, 14, u),
            20,
            q + 1.57,
            'roca',
            1,
            Math.sin(q) < 0,
          );
      }
      hit(0.32, 'roca', { w: 'A', n: 10, R: 80, star: 54, ring: 70, sp: 18, shake: 7 });
      blinkA(0.32, 0.8);
    },
  ),
  'hazard:sticky-web': ofPieces(
    1.2,
    10170,
    [
      [0.05, 'typeBug'],
      [0.45, 'statFall'],
    ],
    (_t, _s, A) => {
      const u = env(0, 1.1, 0.1, 0.2);
      const thread = (i: number, of: number, far: number): [number, number] => [
        A.x + Math.cos((i / of) * TAU) * 90 * far,
        A.foot + Math.sin((i / of) * TAU) * 24 * far,
      ];
      for (let i = 0; i < 9; i++) ln([[A.x, A.foot], thread(i, 9, 1)], 2.6 * u, 'luz', 1, 1);
      for (const far of [0.4, 0.7, 1])
        ln(
          Array.from({ length: 10 }, (_, i) => thread(i, 9, far)),
          2.4 * u,
          'luz',
          1,
          1,
        );
      for (let i = 0; i < 5; i++)
        ln(
          [
            [A.x + (i - 2) * 26, A.foot + 4],
            [A.x + (i - 2) * 12, A.foot - 34 * env(0.2, 1)],
          ],
          3 * u,
          'luz',
        );
      sway(0.2, 0.8, 3, 26);
      icon('flecha', 'aural', 0.45, 1.1, { w: 'A', q: Math.PI, r: 13, dy: -82 });
    },
  ),
  'hazard:swept': ofPieces(1, 10373, [[0.05, 'typeFlying']], (t, _s, A) => {
    winds('viento', {
      n: 5,
      t0: 0.02,
      t1: 0.7,
      w: 3,
      len: 0.35,
      y0: A.foot - 60,
      y1: Math.min(236, A.foot + 6),
    });
    for (let i = 0; i < 8; i++) {
      const u = inn(span(t, 0.1 + i * 0.03, 0.7 + i * 0.03));
      if (u < 1)
        gl(
          i % 2 ? 'pua' : 'cristal',
          A.x + (i - 3.5) * 26 - 260 * u * Math.sign(256 - A.x),
          A.foot - 4 - 80 * u * rnd(i),
          11 * (1 - u),
          u * 14,
          i % 2 ? 'metal' : 'roca',
        );
    }
  }),

  // What a move leaves on a Pokémon for some turns
  'lasting:leech-seed': ofPieces(
    1.2,
    10603,
    [
      [0, 'typeGrass'],
      [0.25, 'damage'],
      [0.6, 'healing'],
    ],
    (_t, _s, A) => {
      for (let k = 0; k < 4; k++)
        ln(
          Array.from({ length: 13 }, (_, i) => {
            const w = i / 12,
              q = w * 7 + k * 1.6;
            return [A.x + Math.cos(q) * (50 - w * 14), A.foot - 4 - w * A.h * 0.8];
          }),
          3.6 * env(0.02, 0.9, 0.15, 0.2),
          'planta',
          1,
          k % 2 === 1,
        );
      blinkA(0.25, 0.65);
      drain('cura', { from: 'A', to: 'D', n: 9, t0: 0.25, t1: 0.6, r: 7, arc: 30 });
    },
  ),
  'lasting:aqua-ring': ofPieces(
    1.1,
    10678,
    [
      [0, 'typeWater'],
      [0.25, 'healing'],
    ],
    () => {
      orbit(null, 'agua', { n: 14, R: 56, sq: 0.28, spd: 5, r: 6, t0: 0.02, t1: 1 });
      heal(0.2, 1.05, 'A', 'agua');
    },
  ),
  'lasting:ingrain': ofPieces(
    1.1,
    10784,
    [
      [0, 'typeGrass'],
      [0.2, 'healing'],
    ],
    (_t, _s, A) => {
      for (let i = 0; i < 6; i++) {
        const q = (Math.PI * i) / 5;
        ln(
          Array.from({ length: 7 }, (_, k) => [
            A.x + (Math.cos(q) * 80 * k) / 6,
            A.foot - 6 + (Math.sin(q) * 12 * k) / 6,
          ]),
          4 * env(0.02, 0.95),
          i % 2 ? 'lodo' : 'planta',
        );
      }
      heal(0.15, 1.05);
    },
  ),
  'lasting:curse': ofPieces(
    1.2,
    10983,
    [
      [0, 'curse'],
      [0.32, 'damage'],
    ],
    (t, _s, A) => {
      dk(0.5);
      flames(A.x, A.foot, 100, 110, 20, 12, env(0.03, 1, 0.15, 0.2), 9, 'sombra', 1);
      gl(
        'aguja',
        A.x,
        mix(-30, A.y - 20, inn(span(t, 0.1, 0.32))),
        26 * (1 - span(t, 0.6, 0.8)),
        Math.PI,
        'metal',
      );
      blinkA(0.32, 0.8);
      tint('A', 'sombra', 0.5, 0.1, 1, 1);
    },
  ),
  'lasting:yawn': ofPieces(
    1.6,
    11058,
    [
      [0.38, 'impact'],
      [0.5, 'doze'],
    ],
    (t, s, A, _D, dir) => {
      dk(0.3);
      gl('burbuja', A.x, A.y - 60, 24 * env(0, 0.4, 0.15, 0.06), 0, 'hada');
      hit(0.4, 'hada', { w: [A.x, A.y - 60], n: 0, star: 0, ring: 50, sp: 12, shake: 0 });
      s.a.rot = -dir * 0.2 * env(0.4, 1.55, 0.3, 0.15);
      zetas(t - 0.3, A, 2);
    },
  ),
  // It drags the defender
  'lasting:destiny-bond': ofPieces(
    1.7,
    11381,
    [
      [0.1, 'curse'],
      [0.65, 'explosion'],
    ],
    (t, _s, A, D) => {
      dk(0.8);
      const u = span(t, 0.1, 0.6);
      for (let i = 0; i < 11; i++)
        gl(
          'eslabon',
          mix(A.x, D.x, i / 10),
          mix(A.y, D.y, i / 10) + Math.sin((i / 10) * Math.PI) * 34 * (1 - u),
          14 * (1 - span(t, 0.9, 1.2)),
          Math.atan2(D.y - A.y, D.x - A.x),
          Math.floor(t * 12) % 11 === i ? 'rojo' : 'sombra',
        );
      hit(0.65, 'sombra', { R: 120, n: 28, star: 64, ring: 110, shake: 9, flash: 0.3 });
      icon('calavera', 'sombra', 0.7, 1.6, { r: 26, dy: -10 });
      tint('D', 'sombra', 0.8, 0.6, 1.6, 0);
    },
  ),
  'lasting:grounded': ofPieces(0.9, 11580, [[0.3, 'heavyBlow']], (t, s, A) => {
    s.a.y -= 30 * (1 - inn(span(t, 0.05, 0.3))) * (t < 0.31 ? 1 : 0);
    hit(0.3, 'arena', {
      w: [A.x, A.foot - 6],
      n: 10,
      R: 50,
      star: 0,
      ring: 0,
      sp: 8,
      shake: 5,
    });
    rings('arena', { w: [A.x, A.foot - 4], t0: 0.3, n: 1, sq: 0.28 });
  }),
  'lasting:blocked': ofPieces(0.9, 11531, [[0.05, 'locked']], () => {
    icon('candado', 'rojo', 0.03, 0.85, { w: 'A', r: 20, dy: -78, mode: 'shake' });
    sway(0.1, 0.5, 2.5, 50);
  }),
  'lasting:held': ofPieces(1, 11637, [[0.05, 'locked']], (_t, _s, A) => {
    for (let i = 0; i < 4; i++)
      gl('eslabon', A.x + (i - 1.5) * 30, A.foot - 12, 13 * env(0.03, 0.9), 0, 'metal');
    sway(0.15, 0.6, 5, 26);
    icon('cruz', 'rojo', 0.1, 0.85, { w: 'A', r: 14, dy: -82 });
  }),
} satisfies Record<string, OwnMove>;

export type EffectId = keyof typeof EFFECTS;
