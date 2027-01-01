import { BallAnimation, BallDefinition } from './ball.model';

const SPRITES_URL = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items';

function ball(
  id: number,
  name: string,
  [labelEs, labelEn]: [string, string],
  animation: BallAnimation,
): BallDefinition {
  return { id, name, label: { es: labelEs, en: labelEn }, animation };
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
 * Every Poké Ball of the game, in the order the picker shows them. They all catch the same but for
 * the {@link SURE_BALL}: what changes is how they look and move. A new one only needs an entry here, with its PokeAPI item id
 * and name: the ball dialog and the animations take it from this list.
 */
export const BALLS: readonly BallDefinition[] = [
  ball(
    4,
    'poke-ball',
    ['Poké Ball', 'Poké Ball'],
    moves('arc', 0.8, 2, 25, 'flash', 'fountain', 'circle', ['#e8403a', '#ffffff']),
  ),
  ball(
    3,
    'great-ball',
    ['Super Ball', 'Great Ball'],
    moves('arc', 0.75, 3, 25, 'shockwave', 'ring', 'circle', ['#2f6fd0', '#e8403a', '#ffffff']),
  ),
  ball(
    2,
    'ultra-ball',
    ['Ultra Ball', 'Ultra Ball'],
    moves('curve', 0.7, 4, 22, 'shockwave', 'sides', 'star', ['#ffd400', '#2b2b2b'], true),
  ),
  ball(
    1,
    'master-ball',
    ['Master Ball', 'Master Ball'],
    moves('corkscrew', 1.4, 6, 12, 'implosion', 'spiral', 'star', ['#8e44ad', '#e056fd'], true),
  ),
  ball(
    5,
    'safari-ball',
    ['Safari Ball', 'Safari Ball'],
    moves('lob', 1, 2, 28, 'quake', 'rain', text('🍂'), ['#6b8e23', '#c2b280']),
  ),
  ball(
    6,
    'net-ball',
    ['Malla Ball', 'Net Ball'],
    moves('curve', 0.85, -3, 30, 'ripple', 'ring', text('🕸'), ['#1abc9c', '#2c3e50']),
  ),
  ball(
    7,
    'dive-ball',
    ['Buceo Ball', 'Dive Ball'],
    moves('drop', 1, 1, 20, 'ripple', 'fountain', text('🫧'), ['#3498db', '#aee2ff'], true),
  ),
  ball(
    8,
    'nest-ball',
    ['Nido Ball', 'Nest Ball'],
    moves('float', 1.2, 1, 18, 'flash', 'spiral', text('🍃'), ['#7ac74c', '#f6e58d'], true),
  ),
  ball(
    9,
    'repeat-ball',
    ['Acopio Ball', 'Repeat Ball'],
    moves('zigzag', 0.9, 4, 25, 'shockwave', 'ring', text('↻'), ['#e67e22', '#f1c40f'], true),
  ),
  ball(
    10,
    'timer-ball',
    ['Turno Ball', 'Timer Ball'],
    moves('arc', 1.1, 8, 15, 'ripple', 'spiral', text('⏱'), ['#e74c3c', '#34495e']),
  ),
  ball(
    11,
    'luxury-ball',
    ['Lujo Ball', 'Luxury Ball'],
    moves('float', 1.3, 2, 14, 'darkness', 'rain', text('✦'), ['#d4af37', '#fff3b0'], true),
  ),
  ball(
    12,
    'premier-ball',
    ['Honor Ball', 'Premier Ball'],
    moves('arc', 0.9, 1, 20, 'flash', 'sides', 'square', ['#ffffff', '#ff6b6b']),
  ),
  ball(
    13,
    'dusk-ball',
    ['Ocaso Ball', 'Dusk Ball'],
    moves('curve', 1, -2, 24, 'darkness', 'stars', text('✧'), ['#2ecc71', '#f39c12'], true),
  ),
  ball(
    14,
    'heal-ball',
    ['Sana Ball', 'Heal Ball'],
    moves('float', 1.1, 1, 16, 'ripple', 'fountain', text('✚'), ['#ff8ac2', '#8ae0ff'], true),
  ),
  ball(
    15,
    'quick-ball',
    ['Veloz Ball', 'Quick Ball'],
    moves('dart', 0.35, 3, 32, 'flash', 'sides', text('⚡'), ['#00b8ff', '#ffe600'], true),
  ),
  ball(
    16,
    'cherish-ball',
    ['Gloria Ball', 'Cherish Ball'],
    moves('lob', 1.1, 3, 20, 'flash', 'stars', text('🎉'), ['#c0392b', '#ffd700']),
  ),
  ball(
    449,
    'lure-ball',
    ['Cebo Ball', 'Lure Ball'],
    moves('lob', 1.2, -1, 35, 'ripple', 'rain', text('💧'), ['#0984e3', '#e17055']),
  ),
  ball(
    450,
    'level-ball',
    ['Nivel Ball', 'Level Ball'],
    moves('zigzag', 1, 2, 22, 'shockwave', 'fountain', text('▲'), ['#f9ca24', '#eb4d4b']),
  ),
  ball(
    451,
    'moon-ball',
    ['Luna Ball', 'Moon Ball'],
    moves('curve', 1.3, -1, 18, 'darkness', 'stars', text('☾'), ['#f5f3ce', '#6c5ce7'], true),
  ),
  ball(
    452,
    'heavy-ball',
    ['Peso Ball', 'Heavy Ball'],
    moves('drop', 0.8, 1, 10, 'quake', 'ring', 'square', ['#636e72', '#b2bec3']),
  ),
  ball(
    453,
    'fast-ball',
    ['Rapid Ball', 'Fast Ball'],
    moves('dart', 0.45, 6, 30, 'shockwave', 'sides', text('»'), ['#ff9f43', '#ee5253'], true),
  ),
  ball(
    454,
    'friend-ball',
    ['Amigo Ball', 'Friend Ball'],
    moves('arc', 1, -2, 20, 'flash', 'fountain', text('♫'), ['#55efc4', '#00b894'], true),
  ),
  ball(
    455,
    'love-ball',
    ['Amor Ball', 'Love Ball'],
    moves('corkscrew', 1.2, 2, 18, 'ripple', 'fountain', text('❤'), ['#fd79a8', '#e84393'], true),
  ),
  ball(
    456,
    'park-ball',
    ['Parque Ball', 'Park Ball'],
    moves('float', 1, -2, 22, 'flash', 'rain', text('🌸'), ['#fdcb6e', '#00cec9']),
  ),
  ball(
    457,
    'sport-ball',
    ['Competi Ball', 'Sport Ball'],
    moves('curve', 0.65, 7, 26, 'quake', 'stars', text('🏆'), ['#d63031', '#fdcb6e']),
  ),
  ball(
    617,
    'dream-ball',
    ['Ensueño Ball', 'Dream Ball'],
    moves('float', 1.5, -1, 12, 'darkness', 'spiral', text('💤'), ['#a29bfe', '#fd9cff'], true),
  ),
  ball(
    887,
    'beast-ball',
    ['Ente Ball', 'Beast Ball'],
    moves('warp', 0.9, 5, 40, 'implosion', 'spiral', text('◆'), ['#00d2d3', '#f368e0'], true),
  ),
  ball(
    2219,
    'lastrange-ball',
    ['Extraña Ball', 'Strange Ball'],
    moves('warp', 1.2, -4, 36, 'ripple', 'stars', text('?'), ['#9c88ff', '#4cd137']),
  ),
  ball(
    2220,
    'lapoke-ball',
    ['Poké Ball Ancestral', 'Ancient Poké Ball'],
    moves('arc', 0.9, 2, 28, 'quake', 'fountain', text('💨'), ['#a0522d', '#e8403a']),
  ),
  ball(
    2221,
    'lagreat-ball',
    ['Super Ball Ancestral', 'Ancient Great Ball'],
    moves('arc', 0.85, 3, 26, 'quake', 'ring', text('💨'), ['#8b5a2b', '#2f6fd0']),
  ),
  ball(
    2222,
    'laultra-ball',
    ['Ultra Ball Ancestral', 'Ancient Ultra Ball'],
    moves('curve', 0.8, 4, 24, 'quake', 'sides', text('💨'), ['#8b5a2b', '#ffd400'], true),
  ),
  ball(
    2223,
    'laheavy-ball',
    ['Peso Ball Ancestral', 'Ancient Heavy Ball'],
    moves('drop', 0.9, 1, 16, 'quake', 'fountain', 'square', ['#7f8c8d', '#a0522d']),
  ),
  ball(
    2224,
    'laleaden-ball',
    ['Kilo Ball Ancestral', 'Ancient Leaden Ball'],
    moves('drop', 0.75, 0, 12, 'quake', 'sides', 'square', ['#57606f', '#2f6fd0']),
  ),
  ball(
    2225,
    'lagigaton-ball',
    ['Quintal Ball Ancestral', 'Ancient Gigaton Ball'],
    moves('drop', 0.65, 0, 8, 'quake', 'rain', 'square', ['#2f3542', '#ffd400'], true),
  ),
  ball(
    2226,
    'lafeather-ball',
    ['Pluma Ball Ancestral', 'Ancient Feather Ball'],
    moves('float', 0.8, 2, 24, 'flash', 'rain', text('🪶'), ['#dff9fb', '#95afc0'], true),
  ),
  ball(
    2227,
    'lawing-ball',
    ['Ala Ball Ancestral', 'Ancient Wing Ball'],
    moves('zigzag', 0.7, 3, 26, 'shockwave', 'sides', text('🪶'), ['#7ed6df', '#22a6b3'], true),
  ),
  ball(
    2228,
    'lajet-ball',
    ['Aero Ball Ancestral', 'Ancient Jet Ball'],
    moves('dart', 0.3, 8, 34, 'shockwave', 'ring', text('✈'), ['#686de0', '#f0f3ff'], true),
  ),
  ball(
    2229,
    'laorigin-ball',
    ['Origen Ball Ancestral', 'Ancient Origin Ball'],
    moves('corkscrew', 1.6, -5, 10, 'implosion', 'stars', text('✴'), ['#f6b93b', '#fff200'], true),
  ),
];

export const DEFAULT_BALL = BALLS[0];

/** It never misses nor lets a Pokémon out */
export const SURE_BALL = BALLS.find(({ name }) => name === 'master-ball')!;

/** How the Poké Ball is thrown, which is how every ball is until it is given another effect */
export const DEFAULT_THROW: BallAnimation = { ...DEFAULT_BALL.animation, trail: true };

/**
 * The animation a throw of this ball plays: the flight, impact and particles of the effect it is
 * thrown with, which is the one of the Poké Ball unless the Workshop fits another, in the colours
 * of the ball thrown so its trail and its particles look like it.
 */
export function throwAnimation(
  { animation }: BallDefinition,
  effect: BallDefinition = DEFAULT_BALL,
): BallAnimation {
  return {
    ...effect.animation,
    trail: effect.animation.trail || effect === DEFAULT_BALL,
    colors: effect.animation.sparkle ? effect.animation.colors : animation.colors,
  };
}

export function ballSpriteUrl(ball: BallDefinition): string {
  return `${SPRITES_URL}/${ball.name}.png`;
}
