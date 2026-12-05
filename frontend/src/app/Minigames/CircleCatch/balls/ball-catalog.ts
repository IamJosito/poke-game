import { PokemonType } from '../../../models/pokemon-detail.model';
import { LEGENDARIES } from '../temper';
import { BallAnimation, BallDefinition, CaptureContext } from './ball.model';

const SPRITES_URL = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items';

/** Families that evolve with a Moon Stone */
const MOON_FAMILIES = [29, 30, 31, 32, 33, 34, 35, 36, 39, 40, 173, 174, 300, 301, 517, 518];
/** Pokémon known for sleeping or for feeding on dreams */
const SLEEPERS = [39, 40, 79, 80, 96, 97, 143];
const ULTRA_BEASTS = [793, 794, 795, 796, 797, 798, 799, 803, 804, 805, 806];

type Power = BallDefinition['power'];
type Condition = (context: CaptureContext) => boolean;

const always =
  (value: number): Power =>
  () =>
    value;

const when =
  (condition: Condition, value: number, otherwise = 1): Power =>
  (context) =>
    condition(context) ? value : otherwise;

const ofType =
  (...types: PokemonType[]): Condition =>
  (context) =>
    context.types.some((type) => types.includes(type));

const oneOf =
  (ids: number[]): Condition =>
  (context) =>
    ids.includes(context.pokemonId);

const firstThrow: Condition = ({ throwNumber }) => throwNumber === 1;

const isNight: Condition = ({ hour }) => hour >= 20 || hour < 6;

function ball(
  id: number,
  name: string,
  [labelEs, labelEn]: [string, string],
  [hintEs, hintEn]: [string, string],
  power: Power,
  animation: BallAnimation,
): BallDefinition {
  return {
    id,
    name,
    label: { es: labelEs, en: labelEn },
    hint: { es: hintEs, en: hintEn },
    power,
    animation,
  };
}

function moves(
  flight: BallAnimation['flight'],
  duration: number,
  spins: number,
  wobble: number,
  impact: BallAnimation['impact'],
  burst: BallAnimation['burst'],
  particle: BallAnimation['particle'],
  colors: BallAnimation['colors'],
  trail = false,
): BallAnimation {
  return { flight, duration, spins, wobble, impact, burst, particle, colors, trail };
}

const text = (value: string) => ({ text: value });

/**
 * Every Poké Ball of the game, in the order the picker shows them. A new one only needs an
 * entry here, with its PokeAPI item id and name: the ball dialog, the capture formula and the
 * animations all take it from this list.
 */
export const BALLS: readonly BallDefinition[] = [
  ball(
    4,
    'poke-ball',
    ['Poké Ball', 'Poké Ball'],
    ['La de siempre.', 'The usual one.'],
    always(1),
    moves('arc', 0.8, 2, 25, 'flash', 'fountain', 'circle', ['#e8403a', '#ffffff']),
  ),
  ball(
    3,
    'great-ball',
    ['Super Ball', 'Great Ball'],
    ['Mejor que una Poké Ball.', 'Better than a Poké Ball.'],
    always(1.5),
    moves('arc', 0.75, 3, 25, 'shockwave', 'ring', 'circle', ['#2f6fd0', '#e8403a', '#ffffff']),
  ),
  ball(
    2,
    'ultra-ball',
    ['Ultra Ball', 'Ultra Ball'],
    ['El doble de fuerte que una Poké Ball.', 'Twice as strong as a Poké Ball.'],
    always(2),
    moves('curve', 0.7, 4, 22, 'shockwave', 'sides', 'star', ['#ffd400', '#2b2b2b'], true),
  ),
  ball(
    1,
    'master-ball',
    ['Master Ball', 'Master Ball'],
    ['Nunca falla.', 'It never fails.'],
    always(Infinity),
    moves('corkscrew', 1.4, 6, 12, 'implosion', 'spiral', 'star', ['#8e44ad', '#e056fd'], true),
  ),
  ball(
    5,
    'safari-ball',
    ['Safari Ball', 'Safari Ball'],
    ['El doble con Normal y Tierra.', 'Twice as strong on Normal and Ground.'],
    when(ofType('normal', 'ground'), 2),
    moves('lob', 1, 2, 28, 'quake', 'rain', text('🍂'), ['#6b8e23', '#c2b280']),
  ),
  ball(
    6,
    'net-ball',
    ['Malla Ball', 'Net Ball'],
    ['Muy buena contra Agua y Bicho.', 'Great against Water and Bug.'],
    when(ofType('water', 'bug'), 3.5),
    moves('curve', 0.85, -3, 30, 'ripple', 'ring', text('🕸'), ['#1abc9c', '#2c3e50']),
  ),
  ball(
    7,
    'dive-ball',
    ['Buceo Ball', 'Dive Ball'],
    ['Muy buena contra Agua.', 'Great against Water.'],
    when(ofType('water'), 3.5),
    moves('drop', 1, 1, 20, 'ripple', 'fountain', text('🫧'), ['#3498db', '#aee2ff'], true),
  ),
  ball(
    8,
    'nest-ball',
    ['Nido Ball', 'Nest Ball'],
    ['Mejor cuanto más débil sea el Pokémon.', 'The weaker the Pokémon, the better.'],
    ({ baseStatTotal }) => Math.min(3.5, Math.max(1, (600 - baseStatTotal) / 100)),
    moves('float', 1.2, 1, 18, 'flash', 'spiral', text('🍃'), ['#7ac74c', '#f6e58d'], true),
  ),
  ball(
    9,
    'repeat-ball',
    ['Acopio Ball', 'Repeat Ball'],
    ['Muy buena si ya tienes alguno de su familia.', 'Great if you own one of its family.'],
    when(({ familyCaught }) => familyCaught, 3.5),
    moves('zigzag', 0.9, 4, 25, 'shockwave', 'ring', text('↻'), ['#e67e22', '#f1c40f'], true),
  ),
  ball(
    10,
    'timer-ball',
    ['Turno Ball', 'Timer Ball'],
    ['Más fuerte con cada lanzamiento.', 'Stronger after every throw.'],
    ({ throwNumber }) => Math.min(4, 1 + (throwNumber - 1) * 0.5),
    moves('arc', 1.1, 8, 15, 'ripple', 'spiral', text('⏱'), ['#e74c3c', '#34495e']),
  ),
  ball(
    11,
    'luxury-ball',
    ['Lujo Ball', 'Luxury Ball'],
    ['Como una Poké Ball, pero con estilo.', 'As strong as a Poké Ball, with style.'],
    always(1),
    moves('float', 1.3, 2, 14, 'darkness', 'rain', text('✦'), ['#d4af37', '#fff3b0'], true),
  ),
  ball(
    12,
    'premier-ball',
    ['Honor Ball', 'Premier Ball'],
    ['Tan fuerte como una Poké Ball.', 'As strong as a Poké Ball.'],
    always(1),
    moves('arc', 0.9, 1, 20, 'flash', 'sides', 'square', ['#ffffff', '#ff6b6b']),
  ),
  ball(
    13,
    'dusk-ball',
    ['Ocaso Ball', 'Dusk Ball'],
    ['Muy buena de 20:00 a 6:00.', 'Great from 20:00 to 6:00.'],
    when(isNight, 3),
    moves('curve', 1, -2, 24, 'darkness', 'stars', text('✧'), ['#2ecc71', '#f39c12'], true),
  ),
  ball(
    14,
    'heal-ball',
    ['Sana Ball', 'Heal Ball'],
    ['Como una Poké Ball, pero cuidadosa.', 'As strong as a Poké Ball, and caring.'],
    always(1),
    moves('float', 1.1, 1, 16, 'ripple', 'fountain', text('✚'), ['#ff8ac2', '#8ae0ff'], true),
  ),
  ball(
    15,
    'quick-ball',
    ['Veloz Ball', 'Quick Ball'],
    ['Excelente en el primer lanzamiento.', 'Excellent on the first throw.'],
    when(firstThrow, 5),
    moves('dart', 0.35, 3, 32, 'flash', 'sides', text('⚡'), ['#00b8ff', '#ffe600'], true),
  ),
  ball(
    16,
    'cherish-ball',
    ['Gloria Ball', 'Cherish Ball'],
    ['Una ball para celebrar.', 'A ball to celebrate with.'],
    always(1),
    moves('lob', 1.1, 3, 20, 'flash', 'stars', text('🎉'), ['#c0392b', '#ffd700']),
  ),
  ball(
    449,
    'lure-ball',
    ['Cebo Ball', 'Lure Ball'],
    ['Bastante buena contra Agua.', 'Very good against Water.'],
    when(ofType('water'), 3),
    moves('lob', 1.2, -1, 35, 'ripple', 'rain', text('💧'), ['#0984e3', '#e17055']),
  ),
  ball(
    450,
    'level-ball',
    ['Nivel Ball', 'Level Ball'],
    ['Mejora al tener 10, 50 y 100 capturados.', 'Stronger with 10, 50 and 100 caught.'],
    ({ caughtCount }) =>
      caughtCount >= 100 ? 8 : caughtCount >= 50 ? 4 : caughtCount >= 10 ? 2 : 1,
    moves('zigzag', 1, 2, 22, 'shockwave', 'fountain', text('▲'), ['#f9ca24', '#eb4d4b']),
  ),
  ball(
    451,
    'moon-ball',
    ['Luna Ball', 'Moon Ball'],
    ['Muy buena con las familias de la Piedra Lunar.', 'Great against Moon Stone families.'],
    when(oneOf(MOON_FAMILIES), 4),
    moves('curve', 1.3, -1, 18, 'darkness', 'stars', text('☾'), ['#f5f3ce', '#6c5ce7'], true),
  ),
  ball(
    452,
    'heavy-ball',
    ['Peso Ball', 'Heavy Ball'],
    ['Mejor cuanto más pese; floja bajo 100 kg.', 'Better on heavy ones; weak under 100 kg.'],
    ({ weightKilograms }) =>
      weightKilograms >= 300 ? 3 : weightKilograms >= 200 ? 2 : weightKilograms >= 100 ? 1.5 : 0.8,
    moves('drop', 0.8, 1, 10, 'quake', 'ring', 'square', ['#636e72', '#b2bec3']),
  ),
  ball(
    453,
    'fast-ball',
    ['Rapid Ball', 'Fast Ball'],
    ['Muy buena con velocidad base de 100 o más.', 'Great against base speed 100 or more.'],
    when(({ baseSpeed }) => baseSpeed >= 100, 4),
    moves('dart', 0.45, 6, 30, 'shockwave', 'sides', text('»'), ['#ff9f43', '#ee5253'], true),
  ),
  ball(
    454,
    'friend-ball',
    ['Amigo Ball', 'Friend Ball'],
    ['Como una Poké Ball, y amistosa.', 'As strong as a Poké Ball, and friendly.'],
    always(1),
    moves('arc', 1, -2, 20, 'flash', 'fountain', text('♫'), ['#55efc4', '#00b894'], true),
  ),
  ball(
    455,
    'love-ball',
    ['Amor Ball', 'Love Ball'],
    ['Excelente en especies casi siempre hembra.', 'Excellent on mostly female species.'],
    when(({ femaleRatio }) => femaleRatio !== null && femaleRatio >= 0.75, 8),
    moves('corkscrew', 1.2, 2, 18, 'ripple', 'fountain', text('❤'), ['#fd79a8', '#e84393'], true),
  ),
  ball(
    456,
    'park-ball',
    ['Parque Ball', 'Park Ball'],
    ['Algo mejor; el doble contra Planta.', 'A bit better; twice as strong on Grass.'],
    when(ofType('grass'), 2, 1.2),
    moves('float', 1, -2, 22, 'flash', 'rain', text('🌸'), ['#fdcb6e', '#00cec9']),
  ),
  ball(
    457,
    'sport-ball',
    ['Competi Ball', 'Sport Ball'],
    ['Buena en general, mejor contra Bicho.', 'Good in general, better against Bug.'],
    when(ofType('bug'), 3, 1.5),
    moves('curve', 0.65, 7, 26, 'quake', 'stars', text('🏆'), ['#d63031', '#fdcb6e']),
  ),
  ball(
    617,
    'dream-ball',
    ['Ensueño Ball', 'Dream Ball'],
    ['Muy buena con los Pokémon dormilones.', 'Great against sleepy Pokémon.'],
    when(oneOf(SLEEPERS), 4),
    moves('float', 1.5, -1, 12, 'darkness', 'spiral', text('💤'), ['#a29bfe', '#fd9cff'], true),
  ),
  ball(
    887,
    'beast-ball',
    ['Ente Ball', 'Beast Ball'],
    ['Solo para Ultraentes; con el resto, fatal.', 'Only for Ultra Beasts; awful otherwise.'],
    when(oneOf(ULTRA_BEASTS), 5, 0.1),
    moves('warp', 0.9, 5, 40, 'implosion', 'spiral', text('◆'), ['#00d2d3', '#f368e0'], true),
  ),
  ball(
    2219,
    'lastrange-ball',
    ['Extraña Ball', 'Strange Ball'],
    ['Rara, pero como una Poké Ball.', 'Odd, but as strong as a Poké Ball.'],
    always(1),
    moves('warp', 1.2, -4, 36, 'ripple', 'stars', text('?'), ['#9c88ff', '#4cd137']),
  ),
  ball(
    2220,
    'lapoke-ball',
    ['Poké Ball de Hisui', 'Hisuian Poké Ball'],
    ['La ball de madera del antiguo Hisui.', 'The wooden ball of old Hisui.'],
    always(1),
    moves('arc', 0.9, 2, 28, 'quake', 'fountain', text('💨'), ['#a0522d', '#e8403a']),
  ),
  ball(
    2221,
    'lagreat-ball',
    ['Super Ball de Hisui', 'Hisuian Great Ball'],
    ['Mejor que la Poké Ball de Hisui.', 'Better than the Hisuian Poké Ball.'],
    always(1.5),
    moves('arc', 0.85, 3, 26, 'quake', 'ring', text('💨'), ['#8b5a2b', '#2f6fd0']),
  ),
  ball(
    2222,
    'laultra-ball',
    ['Ultra Ball de Hisui', 'Hisuian Ultra Ball'],
    ['La ball común más fuerte de Hisui.', 'The strongest common ball of Hisui.'],
    always(2.25),
    moves('curve', 0.8, 4, 24, 'quake', 'sides', text('💨'), ['#8b5a2b', '#ffd400'], true),
  ),
  ball(
    2223,
    'laheavy-ball',
    ['Peso Ball de Hisui', 'Hisuian Heavy Ball'],
    ['Mejor por sorpresa: en el primer tiro.', 'Better by surprise: on the first throw.'],
    when(firstThrow, 2, 1.25),
    moves('drop', 0.9, 1, 16, 'quake', 'fountain', 'square', ['#7f8c8d', '#a0522d']),
  ),
  ball(
    2224,
    'laleaden-ball',
    ['Kilo Ball', 'Leaden Ball'],
    ['Mucho mejor en el primer tiro.', 'Much better on the first throw.'],
    when(firstThrow, 2.75, 1.5),
    moves('drop', 0.75, 0, 12, 'quake', 'sides', 'square', ['#57606f', '#2f6fd0']),
  ),
  ball(
    2225,
    'lagigaton-ball',
    ['Quintal Ball', 'Gigaton Ball'],
    ['Demoledora en el primer tiro.', 'Devastating on the first throw.'],
    when(firstThrow, 3.5, 2),
    moves('drop', 0.65, 0, 8, 'quake', 'rain', 'square', ['#2f3542', '#ffd400'], true),
  ),
  ball(
    2226,
    'lafeather-ball',
    ['Pluma Ball', 'Feather Ball'],
    ['El doble contra Volador.', 'Twice as strong against Flying.'],
    when(ofType('flying'), 2),
    moves('float', 0.8, 2, 24, 'flash', 'rain', text('🪶'), ['#dff9fb', '#95afc0'], true),
  ),
  ball(
    2227,
    'lawing-ball',
    ['Ala Ball', 'Wing Ball'],
    ['Bastante buena contra Volador.', 'Very good against Flying.'],
    when(ofType('flying'), 2.5, 1.25),
    moves('zigzag', 0.7, 3, 26, 'shockwave', 'sides', text('🪶'), ['#7ed6df', '#22a6b3'], true),
  ),
  ball(
    2228,
    'lajet-ball',
    ['Aero Ball', 'Jet Ball'],
    ['Excelente contra Volador.', 'Excellent against Flying.'],
    when(ofType('flying'), 3.5, 1.5),
    moves('dart', 0.3, 8, 34, 'shockwave', 'ring', text('✈'), ['#686de0', '#f0f3ff'], true),
  ),
  ball(
    2229,
    'laorigin-ball',
    ['Origen Ball', 'Origin Ball'],
    ['Hecha para los Pokémon legendarios.', 'Made for legendary Pokémon.'],
    when(oneOf(LEGENDARIES), 5, 1.5),
    moves('corkscrew', 1.6, -5, 10, 'implosion', 'stars', text('✴'), ['#f6b93b', '#fff200'], true),
  ),
];

export const DEFAULT_BALL = BALLS[0];

export function ballSpriteUrl(ball: BallDefinition): string {
  return `${SPRITES_URL}/${ball.name}.png`;
}
