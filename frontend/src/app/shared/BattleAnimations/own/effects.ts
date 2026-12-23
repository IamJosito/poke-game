import type { Fighter, Frame, OwnMove } from './frame';
import { inn, mix, span, TAU } from './maths';
import type { Material } from './palettes';
import { K, ofPieces } from './pieces';

const {
  aura,
  blinkA,
  clouds,
  crackle,
  cuts,
  dk,
  env,
  flames,
  gl,
  heal,
  hit,
  hop,
  icon,
  lz,
  orbit,
  pos,
  rain,
  rings,
  rise,
  size,
  sparks,
  sway,
  tint,
  tornado,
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

/**
 * What happens in a battle besides the moves: statuses, stats, HP and how a blow was. All of them
 * happen to the attacker but those of a blow, whose defender is the one hit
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
} satisfies Record<string, OwnMove>;

export type EffectId = keyof typeof EFFECTS;
