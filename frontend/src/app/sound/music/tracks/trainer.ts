import { bars, repeat, Score } from '../track';

/** Against a trainer: a march that pushes forward */
export const trainer: Score = {
  bpm: 152,
  voices: [
    {
      wave: 'square',
      volume: 0.09,
      score:
        'D5:1 A5:0.5 G5:0.5 F5:1 A5:1 | A#5:1 A5:0.5 G5:0.5 A5:1 D6:1 | ' +
        'C6:1 G5:0.5 E5:0.5 G5:1 C6:1 | C#6:1 B5:0.5 A5:0.5 E5:1 A5:1 | ' +
        'D6:0.5 D6:0.5 C6:0.5 A#5:0.5 A5:1 F5:1 | G5:0.5 A#5:0.5 D6:1 F6:1 D6:1 | ' +
        'E6:1 D6:0.5 C6:0.5 A#5:1 G5:1 | A5:1.5 C#6:0.5 E6:1 -:1',
    },
    {
      wave: 'triangle',
      volume: 0.3,
      score: bars(
        [
          'D2:0.5 D2:0.5',
          'A#1:0.5 A#1:0.5',
          'C2:0.5 C2:0.5',
          'A1:0.5 A1:0.5',
          'D2:0.5 D2:0.5',
          'G1:0.5 G1:0.5',
          'C2:0.5 C2:0.5',
          'A1:0.5 A1:0.5',
        ],
        4,
      ),
    },
    { wave: 'noise', volume: 0.045, score: repeat('x:1 x:0.5 x:0.5', 16) },
  ],
};
