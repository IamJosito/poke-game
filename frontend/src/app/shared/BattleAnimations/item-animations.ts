import type { PokemonType } from '../../models/pokemon-detail.model';
import type { MoveSound } from '../../sound/move-sounds';
import type { Fighter, Frame, OwnMove } from './own/frame';
import { mix, out, span, TAU } from './own/maths';
import type { Material } from './own/palettes';
import { K, ofPieces } from './own/pieces';

/** What an item is seen to do to who holds it, which is the attacker of the stage */
export type ItemPart = 'boost' | 'protect' | 'break';

/** The colour each part of an item takes from the type it is about */
const COLOURS: Record<PokemonType, Material> = {
  normal: 'luz',
  fire: 'lucha',
  water: 'agua',
  electric: 'elec',
  grass: 'planta',
  ice: 'hielo',
  fighting: 'rojo',
  poison: 'veneno',
  ground: 'arena',
  flying: 'viento',
  psychic: 'psi',
  bug: 'bicho',
  rock: 'roca',
  ghost: 'sombra',
  dragon: 'dragon',
  dark: 'oscuro',
  steel: 'metal',
  fairy: 'hada',
};

type Point = [x: number, y: number];

/** The corners of the shield of the design, for a Pokémon 100 units tall */
const SHIELD: Point[] = [
  [0, -61],
  [53, -30],
  [53, 30],
  [0, 61],
  [-53, 30],
  [-53, -30],
];

/** Its middle, wherever it has been moved, with a line of points around or over it */
function outline(A: Fighter, points: Point[], scale: number, closed = true): Point[] {
  const all = closed ? [...points, points[0]] : points;
  return all.map(([x, y]) => [A.x + (x * scale * A.h) / 100, A.y + (y * scale * A.h) / 100]);
}

const CIRCLE: Point[] = Array.from({ length: 40 }, (_, i) => [
  Math.cos((i / 40) * TAU) * 100,
  Math.sin((i / 40) * TAU) * 100,
]);

/** Little gems that fly away from it, [from] and [to] parts of its height */
function gems(
  t: number,
  A: Fighter,
  colour: Material,
  t0: number,
  life: number,
  reach: ((i: number) => [from: number, to: number])[],
  n: number,
  turn: number,
): void {
  for (let i = 0; i < n; i++) {
    const u = (t - t0 - (i % 2) * 0.05) / life;
    if (u <= 0 || u >= 1) {
      continue;
    }
    const [from, to] = reach[i % reach.length](i);
    const angle = (i / n) * TAU + turn;
    const far = mix(from, to, out(u)) * A.h;
    const alpha = 1 - span(u, 0.75, 1);
    K.gl(
      'gema',
      A.x + Math.cos(angle) * far,
      A.y + Math.sin(angle) * far,
      (i % 2 ? 7.5 : 6) * mix(0.5, 1, span(u, 0, 0.3)),
      0,
      colour,
      alpha,
    );
  }
}

/** Two rings close around it and throw sparks: its blow is stronger */
function boost(colour: Material, sound: MoveSound): OwnMove {
  return ofPieces(1.3, 4703, [[0, sound]], (t: number, _s: Frame, A: Fighter) => {
    const e = K.env(0, 1.3, 0.18, 0.25);
    const beat = 1 + 0.07 * Math.sin(Math.PI * span(t, 0.2, 1.1)) ** 2;
    const grown = mix(1.35, 1, out(span(t, 0, 0.3))) * beat;
    K.dk(0.25);
    K.lz('A', colour, 130, e);
    K.ln(outline(A, CIRCLE, 0.52 * grown), 5 * e, colour, 0.95 * e);
    K.ln(outline(A, CIRCLE, 0.44 * grown), 2 * e, 'oro', e);
    gems(t, A, colour, 0.12, 0.95, [() => [0.35, 0.72]], 10, 0);
  });
}

/** A shield goes up in front of it */
function protect(sound: MoveSound): OwnMove {
  return ofPieces(1.3, 4951, [[0, sound]], (t: number, _s: Frame, A: Fighter) => {
    const e = K.env(0.1, 1.3, 0.15, 0.25);
    const size = mix(0.7, 1, out(span(t, 0.1, 0.35))) + 0.05 * Math.sin(span(t, 0.4, 1) * Math.PI);
    K.dk(0.2);
    K.lz('A', 'aural', 130, 0.7 * e);
    K.gl('hexa', A.x, A.y, 0.66 * size * A.h, 0, 'aural', 0.28 * e);
    K.ln(outline(A, SHIELD, size), 4 * e, 'luz', e);
    K.ln(outline(A, SHIELD, size * 0.84), 3 * e, 'aural', 0.9 * e);
    for (const shine of [
      [
        [-35, -18],
        [-6, -35],
      ],
      [
        [-35, -6],
        [9, -32],
      ],
    ] as Point[][]) {
      K.ln(outline(A, shine, size, false), 3 * e, 'luz', e);
    }
  });
}

/** It bursts, and its pieces fly everywhere */
function shatter(colour: Material, sound: MoveSound): OwnMove {
  return ofPieces(0.9, 5119, [[0, sound]], (t: number, s: Frame, A: Fighter) => {
    const u = span(t, 0, 0.45);
    K.lz('A', colour, 110, 1 - span(t, 0.1, 0.7));
    if (u < 1) {
      s.front.star.push([A.x, A.y, A.h * (0.12 + 0.14 * out(u)), 1 - u ** 2, 'oro']);
    }
    s.shake = Math.max(s.shake, 3 * (1 - span(t, 0, 0.25)));
    gems(t, A, colour, 0, 0.8, [() => [0.05, 0.4], () => [0.08, 0.62]], 12, 0.2);
  });
}

/** The animation of what an item does, in the colour of [type], opened by [sound] */
export function itemAnimation(
  part: ItemPart,
  sound: MoveSound,
  type?: PokemonType | null,
): OwnMove {
  const colour = type ? COLOURS[type] : 'oro';
  switch (part) {
    case 'boost':
      return boost(colour, sound);
    case 'protect':
      return protect(sound);
    case 'break':
      return shatter(colour, sound);
  }
}
