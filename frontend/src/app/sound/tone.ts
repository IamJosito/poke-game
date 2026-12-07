/** Shape of a voice: the waves of an oscillator, or white noise for hits and whooshes */
export type Wave = 'square' | 'triangle' | 'sawtooth' | 'sine' | 'noise';

/** One sound in a sequence, in seconds from the moment the sequence starts */
export interface Tone {
  at: number;
  length: number;
  /** Hertz. Noise ignores it */
  frequency: number;
  /** Slides to this pitch by the end of the tone */
  to?: number;
  wave: Wave;
  /** From 0 to 1, before the volume of the bus it plays on */
  volume: number;
}

const NOTE_STEPS: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };

/** Pitch of a note such as `A4`, `C#5` or `Bb3`, tuned to A4 = 440 Hz */
export function frequency(note: string): number {
  const match = /^([A-G])([#b]?)(\d)$/.exec(note);
  if (!match) {
    throw new Error(`Unknown note: ${note}`);
  }
  const [, letter, accidental, octave] = match;
  const shift = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0;
  const steps = NOTE_STEPS[letter] + shift + (Number(octave) - 4) * 12;
  return Math.round(440 * 2 ** (steps / 12) * 100) / 100;
}

/** A note in a sequence, written with its name */
export function note(
  name: string,
  at: number,
  length: number,
  wave: Wave = 'square',
  volume = 0.25,
): Tone {
  return { at, length, frequency: frequency(name), wave, volume };
}

/** A pitch that slides, for whooshes, zaps and falls */
export function slide(
  from: number,
  to: number,
  at: number,
  length: number,
  wave: Wave = 'square',
  volume = 0.25,
): Tone {
  return { at, length, frequency: from, to, wave, volume };
}

/** A burst of noise */
export function noise(at: number, length: number, volume = 0.2): Tone {
  return { at, length, frequency: 0, wave: 'noise', volume };
}

/** Notes one after another, each `step` seconds long */
export function arpeggio(
  names: string[],
  at: number,
  step: number,
  wave: Wave = 'square',
  volume = 0.25,
): Tone[] {
  return names.map((name, index) => note(name, at + index * step, step, wave, volume));
}

/** Seconds until the last tone of a sequence ends */
export function duration(tones: readonly Tone[]): number {
  return Math.max(0, ...tones.map(({ at, length }) => at + length));
}

/** The same sequence, higher or lower by a number of semitones. Noise has no pitch to move */
export function transpose(tones: readonly Tone[], semitones: number): readonly Tone[] {
  if (!semitones) {
    return tones;
  }
  const ratio = 2 ** (semitones / 12);
  return tones.map((tone) =>
    tone.wave === 'noise'
      ? tone
      : {
          ...tone,
          frequency: tone.frequency * ratio,
          ...(tone.to ? { to: tone.to * ratio } : {}),
        },
  );
}
