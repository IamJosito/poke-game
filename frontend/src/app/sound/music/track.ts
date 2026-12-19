import { frequency, Tone, Wave } from '../tone';

/** Background tunes, composed for the app. Each one loops for as long as its screen is open */
export type Music =
  | 'menu'
  | 'pokedex'
  | 'shop'
  | 'workshop'
  | 'arcade'
  | 'throw'
  | 'lights'
  | 'whack'
  | 'idle'
  | 'farm'
  | 'mine'
  | 'training'
  | 'wild'
  | 'trainer'
  | 'leader'
  | 'evolution';

/** How heated the game is: each step brings in the voices waiting for it */
export type Intensity = 0 | 1 | 2;

/**
 * One instrument of a tune. The score lists `note:beats` separated by spaces, with `-` for
 * a rest and `x` for a drum hit; `|` only marks the bars for whoever reads it.
 */
export interface Voice {
  wave: Wave;
  volume: number;
  score: string;
  /** Silent until the game gets this heated; it plays in time with the rest meanwhile */
  from?: Exclude<Intensity, 0>;
}

export interface Score {
  bpm: number;
  voices: Voice[];
}

/** The notes of the voices that are heard together, from a given intensity on */
export interface Layer {
  from: Intensity;
  tones: Tone[];
}

/** Part of each note that sounds, so repeated notes are heard apart */
const LEGATO = 0.85;
/** Length of a drum hit, in seconds */
const HIT = 0.04;

/** A tune ready to play */
export class Track {
  private readonly beat: number;

  constructor(private readonly score: Score) {
    this.beat = 60 / score.bpm;
  }

  /** Seconds of one pass, before it starts again */
  get length(): number {
    return Math.max(...this.beats()) * this.beat;
  }

  /** Beats of each voice, which must be the same for the tune to loop well */
  beats(): number[] {
    return this.score.voices.map(({ score }) =>
      this.tokens(score).reduce((sum, [, beats]) => sum + beats, 0),
    );
  }

  /** Every note of one pass, the voices of the same intensity together and the calmest first */
  layers(): Layer[] {
    const layers = new Map<Intensity, Tone[]>();
    for (const voice of this.score.voices) {
      const from = voice.from ?? 0;
      layers.set(from, [...(layers.get(from) ?? []), ...this.tones(voice)]);
    }
    return [...layers].map(([from, tones]) => ({ from, tones })).sort((a, b) => a.from - b.from);
  }

  private tones({ wave, volume, score }: Voice): Tone[] {
    let at = 0;
    const tones: Tone[] = [];
    for (const [name, beats] of this.tokens(score)) {
      const seconds = beats * this.beat;
      if (name === 'x') {
        tones.push({ at, length: HIT, frequency: 0, wave: 'noise', volume });
      } else if (name !== '-') {
        tones.push({ at, length: seconds * LEGATO, frequency: frequency(name), wave, volume });
      }
      at += seconds;
    }
    return tones;
  }

  private tokens(score: string): [name: string, beats: number][] {
    return score
      .split(/\s+/)
      .filter((part) => part && part !== '|')
      .map((token) => {
        const [name, beats] = token.split(':');
        return [name, Number(beats)];
      });
  }
}

/** The same bar again and again */
export const repeat = (bar: string, times: number) => Array(times).fill(bar).join(' | ');

/** A bar for each chord, made of one pattern played [times] times */
export const bars = (chords: string[], times: number) =>
  chords.map((chord) => Array(times).fill(chord).join(' ')).join(' | ');
