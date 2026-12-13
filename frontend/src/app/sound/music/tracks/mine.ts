import { repeat, Score } from '../track';

/** Quiet and roomy, like the inside of a cave */
export const mine: Score = {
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
};
