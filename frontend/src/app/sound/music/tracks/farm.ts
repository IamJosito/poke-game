import { Score } from '../track';

/** Sunny and unhurried, while the apricorns grow */
export const farm: Score = {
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
};
