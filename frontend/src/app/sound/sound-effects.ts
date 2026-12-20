import { arpeggio, note, noise, slide, Tone } from './tone';

/**
 * Short sounds of the app, all made up for it and played by the synthesizer, so there are
 * no audio files to download.
 */
export type SoundEffect =
  | 'select'
  | 'cursor'
  | 'back'
  | 'open'
  | 'close'
  | 'throw'
  | 'tooSoft'
  | 'miss'
  | 'hit'
  | 'goodThrow'
  | 'shake'
  | 'heartbeat'
  | 'caught'
  | 'shiny'
  | 'breakOut'
  | 'fled'
  | 'appear'
  | 'release'
  | 'light1'
  | 'light2'
  | 'light3'
  | 'light4'
  | 'light5'
  | 'wrong'
  | 'coins'
  | 'purchase'
  | 'place'
  | 'replace'
  | 'withdraw'
  | 'fill'
  | 'result'
  | 'craft'
  | 'craftDone'
  | 'pickHit'
  | 'crackGrow'
  | 'mineCollapse'
  | 'mineralFound'
  | 'digOver'
  | 'apricornPop'
  | 'bagDrop'
  | 'reward'
  | 'energyBack'
  | 'train'
  | 'tin'
  | 'stamp'
  | 'jPoco'
  | 'jRaro'
  | 'jLeg'
  | 'record'
  | 'casi'
  | 'decoy'
  | 'rayo'
  | 'whoosh'
  | 'pop'
  | 'cry'
  | 'faint'
  | 'lowhp'
  | 'beam'
  | 'ballOpen'
  | 'slash'
  | 'ember'
  | 'growl'
  | 'smoke'
  | 'poison'
  | 'sleep'
  | 'zap'
  | 'freeze'
  | 'confuse'
  | 'statdown'
  | 'statup'
  | 'attackMiss'
  | 'exptick'
  | 'levelup'
  | 'evomusic'
  | 'evo'
  | 'defeat';

/** The fanfare of a catch, which the one of an uncommon Pokémon builds on */
const CAUGHT: readonly Tone[] = [
  note('C7', 0, 0.03, 'square', 0.2),
  noise(0, 0.04, 0.2),
  ...arpeggio(['G4', 'C5', 'E5'], 0.25, 0.11, 'square', 0.22),
  note('G5', 0.58, 0.22, 'square', 0.22),
  note('E5', 0.8, 0.11, 'square', 0.22),
  note('G5', 0.91, 0.11, 'square', 0.22),
  note('C6', 1.02, 0.55, 'square', 0.24),
  ...arpeggio(['C3', 'G3', 'C4', 'E3'], 0.25, 0.22, 'triangle', 0.35),
  note('C3', 1.02, 0.55, 'triangle', 0.35),
];

export const SOUND_EFFECTS: Record<SoundEffect, readonly Tone[]> = {
  /** A button or a link */
  select: [note('E6', 0, 0.04, 'square', 0.18), note('B6', 0.04, 0.06, 'square', 0.18)],
  /** Moving through a list */
  cursor: [note('A6', 0, 0.035, 'square', 0.12)],
  back: [note('B5', 0, 0.05, 'square', 0.18), note('E5', 0.05, 0.08, 'square', 0.18)],
  /** A window opens, like the entry of a Pokémon */
  open: arpeggio(['C5', 'E5', 'G5', 'C6'], 0, 0.045, 'square', 0.18),
  close: arpeggio(['G5', 'E5', 'C5'], 0, 0.045, 'square', 0.16),
  throw: [noise(0, 0.25, 0.12), slide(260, 900, 0, 0.25, 'triangle', 0.25)],
  /** A drag too soft to be a throw: the ball springs back */
  tooSoft: [slide(420, 240, 0, 0.12, 'sine', 0.3), slide(300, 380, 0.12, 0.1, 'sine', 0.2)],
  /** The ball hits the ground and rolls away */
  miss: [
    slide(520, 140, 0, 0.3, 'triangle', 0.3),
    noise(0.3, 0.06, 0.18),
    noise(0.55, 0.05, 0.1),
    noise(0.75, 0.04, 0.06),
  ],
  /** The ball hits the Pokémon and takes it in */
  hit: [
    noise(0, 0.08, 0.3),
    slide(240, 110, 0, 0.1, 'square', 0.25),
    slide(1400, 180, 0.08, 0.35, 'sine', 0.22),
  ],
  /** A Nice or better throw: played higher the better the throw and the longer the streak */
  goodThrow: [
    ...arpeggio(['E5', 'A5', 'C#6'], 0, 0.05, 'square', 0.16),
    note('E6', 0.15, 0.12, 'triangle', 0.25),
  ],
  /** One wobble of the ball on the ground */
  shake: [noise(0, 0.03, 0.25), slide(190, 150, 0, 0.09, 'triangle', 0.4)],
  /** Two deep heartbeats while the last shake is awaited */
  heartbeat: [0, 0.45].flatMap((at) => [
    slide(75, 45, at, 0.12, 'sine', 0.7),
    slide(65, 40, at + 0.17, 0.14, 'sine', 0.55),
  ]),
  /** The ball clicks shut and a short fanfare plays */
  caught: CAUGHT,
  /** A shiny Pokémon shows its colours: a quick sparkle up high */
  shiny: [
    ...arpeggio(['E6', 'G#6', 'B6', 'E7'], 0, 0.06, 'triangle', 0.22),
    ...arpeggio(['B6', 'E7'], 0.3, 0.08, 'sine', 0.18),
  ],
  /** The ball pops open and the Pokémon is out again */
  breakOut: [noise(0, 0.12, 0.3), slide(180, 820, 0, 0.18, 'square', 0.22)],
  /** The Pokémon runs away */
  fled: [
    slide(700, 900, 0, 0.08, 'square', 0.18),
    ...[0.12, 0.22, 0.32].map((at, index) => slide(600 - index * 120, 300 - index * 80, at, 0.08)),
  ],
  /** A wild Pokémon shows up */
  appear: arpeggio(['A4', 'C5', 'E5', 'A5', 'E6'], 0, 0.05, 'triangle', 0.3),
  /** A Pokémon goes back to the wild */
  release: [
    ...arpeggio(['C6', 'A5', 'F5', 'D5', 'A4'], 0, 0.08, 'triangle', 0.3),
    slide(800, 2400, 0.4, 0.4, 'sine', 0.12),
  ],
  /** Each light of the memory minigame has its own note, so patterns can be heard too */
  light1: [note('C5', 0, 0.2, 'triangle', 0.4)],
  light2: [note('D5', 0, 0.2, 'triangle', 0.4)],
  light3: [note('E5', 0, 0.2, 'triangle', 0.4)],
  light4: [note('G5', 0, 0.2, 'triangle', 0.4)],
  light5: [note('A5', 0, 0.2, 'triangle', 0.4)],
  /** A light pressed out of turn */
  wrong: [note('Eb3', 0, 0.12, 'sawtooth', 0.22), note('C3', 0.13, 0.25, 'sawtooth', 0.22)],
  /** Money comes in: a couple of bright coin clinks */
  coins: [
    note('B5', 0, 0.05, 'square', 0.14),
    note('E6', 0.05, 0.16, 'square', 0.14),
    note('B6', 0.16, 0.05, 'square', 0.1),
    note('E7', 0.21, 0.14, 'square', 0.1),
  ],
  /** Money goes out to buy something: the coins drop and the item shines */
  purchase: [
    note('E6', 0, 0.05, 'square', 0.14),
    note('B5', 0.05, 0.08, 'square', 0.14),
    ...arpeggio(['E6', 'G#6', 'B6'], 0.16, 0.05, 'triangle', 0.2),
  ],
  /** A material lands on a slot of the crafting table */
  place: [note('A5', 0, 0.05, 'triangle', 0.35)],
  /** A material takes the place of another one */
  replace: [note('A5', 0, 0.04, 'triangle', 0.3), note('D5', 0.05, 0.07, 'triangle', 0.35)],
  /** Materials go back from the table to the inventory */
  withdraw: [slide(520, 260, 0, 0.14, 'sine', 0.22)],
  /** A whole recipe is laid at once: a run of quick taps */
  fill: [0, 0.06, 0.12, 0.18, 0.24].map((at) => note('A5', at, 0.035, 'triangle', 0.3)),
  /** The table makes something: a short sparkle */
  result: arpeggio(['E6', 'A6', 'C#7'], 0, 0.05, 'sine', 0.2),
  /** A blow of the hammer and its spark; a batch plays it once for each craft */
  craft: [
    noise(0, 0.04, 0.3),
    slide(260, 150, 0, 0.07, 'square', 0.25),
    noise(0.09, 0.03, 0.15),
    note('E6', 0.1, 0.09, 'triangle', 0.25),
  ],
  /** Closes a batch */
  craftDone: arpeggio(['G5', 'C6', 'E6', 'G6'], 0, 0.06, 'square', 0.18),
  /** The pickaxe against the rock: a dry blow, played a bit higher or lower each time */
  pickHit: [noise(0, 0.035, 0.3), slide(320, 130, 0, 0.06, 'square', 0.22)],
  /** The crack grows: the rock creaks and splits */
  crackGrow: [
    noise(0, 0.02, 0.16),
    noise(0.035, 0.015, 0.1),
    slide(160, 90, 0.035, 0.07, 'sawtooth', 0.1),
    noise(0.085, 0.025, 0.13),
  ],
  /** The mine comes down: a deep rumble with rocks falling */
  mineCollapse: [
    slide(110, 35, 0, 0.9, 'sawtooth', 0.3),
    slide(70, 30, 0.15, 1, 'sine', 0.6),
    ...[0, 0.16, 0.3, 0.47, 0.66].map((at, index) => noise(at, 0.18, 0.3 - index * 0.04)),
  ],
  /** A whole mineral is unearthed: a short bright fanfare */
  mineralFound: [
    ...arpeggio(['G5', 'B5', 'D6'], 0, 0.07, 'square', 0.18),
    note('G6', 0.21, 0.25, 'square', 0.2),
    ...arpeggio(['B6', 'D7'], 0.3, 0.06, 'sine', 0.14),
  ],
  /** The expedition is over and its loot is shown */
  digOver: [
    ...arpeggio(['A4', 'C5', 'E5'], 0, 0.12, 'triangle', 0.35),
    note('D5', 0.36, 0.12, 'triangle', 0.35),
    note('A5', 0.48, 0.45, 'triangle', 0.35),
    note('A3', 0, 0.36, 'sine', 0.3),
    note('F3', 0.48, 0.45, 'sine', 0.3),
  ],
  /** A tree spits its apricorn: a pop that climbs */
  apricornPop: [noise(0, 0.02, 0.15), slide(280, 840, 0, 0.09, 'sine', 0.35)],
  /** The apricorn whistles down into the bag, which takes it softly */
  bagDrop: [
    slide(1500, 700, 0, 0.14, 'sine', 0.12),
    slide(180, 90, 0.15, 0.1, 'sine', 0.45),
    noise(0.15, 0.03, 0.08),
  ],
  /** Every tree was collected: the reward */
  reward: [
    ...arpeggio(['C5', 'E5', 'G5'], 0, 0.09, 'square', 0.18),
    note('C6', 0.27, 0.16, 'square', 0.2),
    note('A5', 0.45, 0.1, 'square', 0.18),
    note('C6', 0.57, 0.45, 'square', 0.22),
    ...arpeggio(['E6', 'G6', 'C7'], 0.7, 0.06, 'triangle', 0.18),
    note('C3', 0.27, 0.3, 'triangle', 0.35),
    note('F3', 0.57, 0.45, 'triangle', 0.35),
  ],
  /** Energy of the mine came back: a short tinkle */
  energyBack: [
    note('E7', 0, 0.06, 'sine', 0.18),
    note('B6', 0.07, 0.06, 'sine', 0.16),
    note('G#7', 0.14, 0.18, 'sine', 0.16),
  ],
  /** The training was paid and done: a thud and a rising flourish */
  train: [
    noise(0, 0.06, 0.25),
    slide(140, 80, 0, 0.12, 'square', 0.25),
    ...arpeggio(['C5', 'E5', 'G5', 'C6', 'E6'], 0.12, 0.06, 'square', 0.16),
    note('G6', 0.45, 0.25, 'triangle', 0.22),
  ],
  /** A coin of a celebration reaches the wallet, each one a semitone higher */
  tin: [note('B6', 0, 0.04, 'square', 0.11), note('E7', 0.035, 0.08, 'square', 0.09)],
  /** The name of the Pokémon is stamped */
  stamp: [noise(0, 0.05, 0.32), slide(170, 70, 0, 0.14, 'square', 0.3)],
  /** An uncommon Pokémon is caught */
  jPoco: [...CAUGHT, ...arpeggio(['E6', 'G6', 'C7'], 1.1, 0.06, 'triangle', 0.2)],
  /** A rare Pokémon is caught */
  jRaro: [
    ...arpeggio(['C5', 'E5', 'G5', 'C6', 'E6', 'G6'], 0, 0.06, 'square', 0.2),
    note('C7', 0.36, 0.5, 'square', 0.2),
    note('C3', 0.36, 0.5, 'triangle', 0.35),
    note('G3', 0.86, 0.3, 'triangle', 0.3),
    ...arpeggio(['E6', 'G6', 'C7', 'E7'], 0.9, 0.06, 'sine', 0.16),
    note('C6', 1.2, 0.6, 'square', 0.22),
    note('C3', 1.2, 0.6, 'triangle', 0.35),
  ],
  /** A legendary Pokémon is caught */
  jLeg: [
    ...arpeggio(['G4', 'C5', 'E5', 'G5'], 0, 0.1, 'square', 0.2),
    note('C6', 0.4, 0.35, 'square', 0.24),
    note('B5', 0.75, 0.12, 'square', 0.22),
    note('C6', 0.87, 0.12, 'square', 0.22),
    note('E6', 0.99, 0.12, 'square', 0.22),
    note('G6', 1.11, 0.9, 'square', 0.24),
    ...arpeggio(['C3', 'G3', 'C4', 'G3', 'C3', 'E3'], 0, 0.2, 'triangle', 0.38),
    note('C3', 1.2, 0.9, 'triangle', 0.4),
    ...arpeggio(['E6', 'G#6', 'B6', 'E7'], 1.6, 0.06, 'triangle', 0.18),
    ...arpeggio(['B6', 'E7'], 1.9, 0.08, 'sine', 0.16),
  ],
  /** A new record of the arcade */
  record: [
    ...arpeggio(['C6', 'E6', 'G6', 'C7'], 0, 0.05, 'sine', 0.2),
    note('E7', 0.2, 0.25, 'triangle', 0.18),
  ],
  /** So close */
  casi: [slide(330, 247, 0, 0.18, 'triangle', 0.32), note('A3', 0.2, 0.26, 'triangle', 0.28)],
  /** A decoy of the reflex minigame was tapped */
  decoy: [noise(0, 0.06, 0.25), slide(150, 95, 0, 0.3, 'sawtooth', 0.22)],
  /** A lightning fast tap */
  rayo: arpeggio(['E6', 'B6', 'E7'], 0, 0.035, 'square', 0.13),
  /** The Pokémon caught leaves to make room for the next */
  whoosh: [slide(300, 900, 0, 0.22, 'sine', 0.12), noise(0, 0.18, 0.05)],
  /** A window pops up */
  pop: [slide(280, 840, 0, 0.09, 'sine', 0.3)],
  /** A Pokémon cries as it comes out */
  cry: [
    slide(520, 880, 0, 0.12, 'sawtooth', 0.16),
    slide(880, 420, 0.12, 0.24, 'sawtooth', 0.16),
    noise(0, 0.3, 0.05),
  ],
  /** A Pokémon faints */
  faint: [slide(640, 110, 0, 0.6, 'square', 0.16)],
  /** The warning of little health left */
  lowhp: [note('A5', 0, 0.08, 'square', 0.12), note('A5', 0.14, 0.08, 'square', 0.12)],
  /** The red ray that takes a Pokémon back */
  beam: [slide(1300, 300, 0, 0.35, 'sine', 0.2), noise(0, 0.3, 0.06)],
  /** The Poké Ball of a battle opens */
  ballOpen: [noise(0, 0.1, 0.25), slide(400, 1500, 0, 0.18, 'triangle', 0.22)],
  slash: [noise(0, 0.06, 0.3), slide(2200, 400, 0, 0.12, 'sawtooth', 0.12)],
  ember: [noise(0, 0.3, 0.18), slide(320, 120, 0, 0.3, 'sawtooth', 0.12)],
  growl: [slide(180, 140, 0, 0.45, 'sawtooth', 0.2), slide(190, 130, 0.05, 0.45, 'square', 0.12)],
  smoke: [noise(0, 0.55, 0.15)],
  poison: [...arpeggio(['C4', 'Eb4', 'Gb4', 'A4'], 0, 0.08, 'sawtooth', 0.12), noise(0, 0.3, 0.06)],
  /** Falling asleep */
  sleep: [slide(420, 300, 0, 0.3, 'sine', 0.2), slide(360, 260, 0.35, 0.32, 'sine', 0.18)],
  /** Paralysis */
  zap: [
    noise(0, 0.15, 0.2),
    slide(1800, 600, 0, 0.1, 'square', 0.12),
    slide(1600, 500, 0.12, 0.1, 'square', 0.12),
  ],
  freeze: [...arpeggio(['E7', 'B6', 'G6', 'E6'], 0, 0.05, 'triangle', 0.16), noise(0, 0.2, 0.08)],
  confuse: arpeggio(['C6', 'E6', 'C6', 'E6'], 0, 0.08, 'sine', 0.14),
  /** A stat goes down */
  statdown: arpeggio(['E5', 'C5', 'A4', 'F4'], 0, 0.07, 'triangle', 0.22),
  statup: arpeggio(['F4', 'A4', 'C5', 'E5'], 0, 0.07, 'triangle', 0.22),
  /** An attack misses */
  attackMiss: [slide(500, 900, 0, 0.12, 'sine', 0.15)],
  /** Each step of the experience bar, played higher as it fills */
  exptick: [note('A5', 0, 0.03, 'square', 0.08)],
  levelup: [
    ...arpeggio(['C5', 'E5', 'G5', 'C6'], 0, 0.08, 'square', 0.22),
    note('E6', 0.32, 0.12, 'square', 0.22),
    note('G6', 0.44, 0.45, 'square', 0.24),
    ...arpeggio(['C3', 'G3', 'C4'], 0, 0.16, 'triangle', 0.35),
  ],
  /** The climb under the tune of an evolution */
  evo: arpeggio(['C4', 'E4', 'G4', 'C5', 'E5', 'G5', 'C6', 'E6'], 0, 0.42, 'triangle', 0.16),
  /** A battle is lost */
  defeat: [
    ...arpeggio(['G4', 'E4', 'C4'], 0, 0.22, 'square', 0.18),
    note('A3', 0.66, 0.6, 'square', 0.18),
    note('A2', 0.66, 0.7, 'triangle', 0.35),
  ],
  /** The tune of an evolution */
  evomusic: [
    ...(
      [
        ['E5', 0],
        ['G5', 0.225],
        ['C6', 0.45],
        ['B5', 0.675],
        ['C6', 0.9],
        ['A5', 1.125],
        ['F5', 1.35],
        ['A5', 1.575],
        ['D6', 1.8],
        ['C6', 2.025],
        ['B5', 2.25],
        ['G5', 2.475],
        ['B5', 2.7],
        ['D6', 2.925],
        ['G6', 3.15],
        ['F6', 3.375],
      ] as const
    ).map(([name, at]) => note(name, at, 0.2, 'square', 0.11)),
    ...(
      [
        ['C3', 0],
        ['A2', 0.9],
        ['F2', 1.8],
        ['G2', 2.7],
      ] as const
    ).map(([name, at]) => note(name, at, 0.85, 'triangle', 0.32)),
    note('C6', 3.6, 0.6, 'square', 0.14),
    note('C3', 3.6, 0.6, 'triangle', 0.32),
  ],
};
