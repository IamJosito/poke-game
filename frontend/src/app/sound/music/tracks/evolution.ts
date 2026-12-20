import { Score } from '../track';

/** The tune of the design while a Pokémon evolves */
export const evolution: Score = {
  bpm: 400 / 3,
  voices: [
    {
      wave: 'square',
      volume: 0.11,
      score:
        'E5:0.5 G5:0.5 C6:0.5 B5:0.5 C6:0.5 A5:0.5 F5:0.5 A5:0.5 | ' +
        'D6:0.5 C6:0.5 B5:0.5 G5:0.5 B5:0.5 D6:0.5 G6:0.5 F6:0.5',
    },
    { wave: 'triangle', volume: 0.32, score: 'C3:2 A2:2 | F2:2 G2:2' },
  ],
};
