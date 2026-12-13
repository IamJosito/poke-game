import { frequency, Tone, Wave } from './tone';

/** Background tunes, composed for the app. Each one loops for as long as its screen is open */
export type Music = 'menu' | 'pokedex' | 'wild' | 'farm' | 'mine';

/**
 * One instrument of a tune. The score lists `note:beats` separated by spaces, with `-` for
 * a rest and `x` for a drum hit; `|` only marks the bars for whoever reads it.
 */
interface Voice {
  wave: Wave;
  volume: number;
  score: string;
}

interface Track {
  bpm: number;
  voices: Voice[];
}

/** The same bar again and again */
const repeat = (bar: string, times: number) => Array(times).fill(bar).join(' | ');

/** Root and fifth, a bar of eighths per chord */
const bass = (chords: string[]) => chords.map((chord) => repeat(chord, 4)).join(' | ');

const TRACKS: Record<Music, Track> = {
  // Sunny and unhurried, while the apricorns grow
  farm: {
    bpm: 100,
    voices: [
      {
        wave: 'triangle',
        volume: 0.28,
        score:
          'D5:1 G5:1 B5:1.5 A5:0.5 | G5:1 E5:1 G5:2 | C5:1 E5:1 A5:1 G5:1 | F#5:1.5 E5:0.5 D5:2 | ' +
          'D5:1 G5:1 B5:1 D6:1 | C6:1.5 B5:0.5 G5:2 | A5:1 C6:1 B5:1 F#5:1 | G5:3 -:1',
      },
      {
        wave: 'sine',
        volume: 0.35,
        score:
          'G2:2 D3:2 | E2:2 B2:2 | A2:2 E3:2 | D3:2 A2:2 | ' +
          'G2:2 D3:2 | C3:2 G2:2 | D3:2 A2:2 | G2:2 D3:2',
      },
    ],
  },
  // Quiet and roomy, like the inside of a cave
  mine: {
    bpm: 76,
    voices: [
      {
        wave: 'triangle',
        volume: 0.24,
        score:
          'E4:1.5 A4:0.5 C5:2 | B4:1 G4:1 E4:2 | F4:1.5 A4:0.5 D5:2 | C5:1 B4:1 G#4:2 | ' +
          'A4:1 C5:1 E5:2 | D5:1.5 C5:0.5 A4:2 | B4:1 D5:1 C5:1 B4:1 | A4:3 -:1',
      },
      {
        wave: 'sine',
        volume: 0.35,
        score: 'A2:4 | E2:4 | D2:4 | E2:4 | A2:4 | F2:4 | E2:4 | A2:4',
      },
      // Drops of water, now and then
      { wave: 'sine', volume: 0.06, score: repeat('-:2.5 E6:0.5 -:4 B5:0.5 -:0.5', 4) },
    ],
  },
  // Cheerful and bouncy, for the menus
  menu: {
    bpm: 132,
    voices: [
      {
        wave: 'square',
        volume: 0.14,
        score:
          'E5:1 G5:0.5 C6:0.5 B5:1 G5:1 | A5:1 F5:0.5 A5:0.5 G5:2 | ' +
          'E5:1 G5:0.5 C6:0.5 D6:1 C6:0.5 B5:0.5 | A5:1.5 G5:0.5 F5:1 E5:1 | ' +
          'F5:1 A5:0.5 C6:0.5 B5:1 A5:1 | G5:1 E5:0.5 G5:0.5 C6:2 | ' +
          'D6:1 C6:0.5 B5:0.5 A5:1 B5:1 | C6:3 -:1',
      },
      {
        wave: 'triangle',
        volume: 0.3,
        score: bass([
          'C3:0.5 G3:0.5',
          'F2:0.5 C3:0.5',
          'C3:0.5 G3:0.5',
          'G2:0.5 D3:0.5',
          'F2:0.5 C3:0.5',
          'C3:0.5 G3:0.5',
          'G2:0.5 D3:0.5',
          'C3:0.5 G3:0.5',
        ]),
      },
      { wave: 'noise', volume: 0.04, score: repeat('-:0.5 x:0.5', 32) },
    ],
  },
  // Calm, for browsing the Pokédex
  pokedex: {
    bpm: 96,
    voices: [
      {
        wave: 'triangle',
        volume: 0.3,
        score:
          'A4:1 C5:1 F5:1 E5:1 | D5:1.5 C5:0.5 A4:2 | Bb4:1 D5:1 G5:1 F5:1 | E5:3 -:1 | ' +
          'A4:1 C5:1 F5:1 A5:1 | G5:1.5 F5:0.5 D5:2 | Bb4:1 C5:1 E5:1 G5:1 | F5:3 -:1',
      },
      {
        wave: 'sine',
        volume: 0.35,
        score:
          'F2:2 C3:2 | D3:2 A2:2 | Bb2:2 F3:2 | C3:2 G2:2 | ' +
          'F2:2 C3:2 | D3:2 A2:2 | C3:2 G2:2 | F2:2 C3:2',
      },
    ],
  },
  // Tense and fast, while a wild Pokémon is around
  wild: {
    bpm: 152,
    voices: [
      {
        wave: 'square',
        volume: 0.12,
        score:
          'A4:0.5 C5:0.5 E5:0.5 A5:1 G5:0.5 E5:1 | D5:0.5 E5:0.5 C5:1 B4:0.5 A4:0.5 -:1 | ' +
          'F5:0.5 E5:0.5 F5:0.5 A5:1 G5:0.5 F5:1 | G5:1.5 D5:0.5 B4:2 | ' +
          'A4:0.5 C5:0.5 E5:0.5 A5:1 B5:0.5 C6:1 | B5:0.5 A5:0.5 G5:1 E5:2 | ' +
          'F5:1 A5:1 C6:1 A5:1 | G#5:2 E5:1 B4:1',
      },
      {
        wave: 'sawtooth',
        volume: 0.1,
        score: bass([
          'A2:0.5 A3:0.5',
          'A2:0.5 A3:0.5',
          'F2:0.5 F3:0.5',
          'G2:0.5 G3:0.5',
          'A2:0.5 A3:0.5',
          'A2:0.5 A3:0.5',
          'F2:0.5 F3:0.5',
          'E2:0.5 E3:0.5',
        ]),
      },
      { wave: 'noise', volume: 0.05, score: repeat('x:0.5 x:0.25 x:0.25 x:0.5 x:0.5', 16) },
    ],
  },
};

/** Part of each note that sounds, so repeated notes are heard apart */
const LEGATO = 0.85;
/** Length of a drum hit, in seconds */
const HIT = 0.04;

/** Every note of one pass of a tune, and how long the pass lasts before it starts again */
export function musicTones(music: Music): { tones: Tone[]; length: number } {
  const { bpm, voices } = TRACKS[music];
  const beat = 60 / bpm;
  let length = 0;
  const tones = voices.flatMap(({ wave, volume, score }) => {
    let at = 0;
    const voice: Tone[] = [];
    for (const token of score.split(/\s+/).filter((part) => part && part !== '|')) {
      const [name, beats] = token.split(':');
      const seconds = Number(beats) * beat;
      if (name === 'x') {
        voice.push({ at, length: HIT, frequency: 0, wave: 'noise', volume });
      } else if (name !== '-') {
        voice.push({ at, length: seconds * LEGATO, frequency: frequency(name), wave, volume });
      }
      at += seconds;
    }
    length = Math.max(length, at);
    return voice;
  });
  return { tones, length };
}

/** Beats in each voice of a tune, which must be the same for it to loop well */
export function voiceBeats(music: Music): number[] {
  return TRACKS[music].voices.map(({ score }) =>
    score
      .split(/\s+/)
      .filter((part) => part && part !== '|')
      .reduce((sum, token) => sum + Number(token.split(':')[1]), 0),
  );
}
