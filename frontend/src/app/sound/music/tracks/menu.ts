import { bars, repeat, Score } from '../track';

/** Cheerful and bouncy, for the menus */
export const menu: Score = {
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
      score: bars(
        [
          'C3:0.5 G3:0.5',
          'F2:0.5 C3:0.5',
          'C3:0.5 G3:0.5',
          'G2:0.5 D3:0.5',
          'F2:0.5 C3:0.5',
          'C3:0.5 G3:0.5',
          'G2:0.5 D3:0.5',
          'C3:0.5 G3:0.5',
        ],
        4,
      ),
    },
    { wave: 'noise', volume: 0.04, score: repeat('-:0.5 x:0.5', 32) },
  ],
};
