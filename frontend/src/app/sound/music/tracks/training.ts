import { bars, Score } from '../track';

/** Driven, like a gym session: a steady drum and a bass that keeps pushing */
export const training: Score = {
  bpm: 132,
  voices: [
    {
      wave: 'square',
      volume: 0.09,
      score:
        'E5:0.5 G5:0.5 B5:1 A5:0.5 G5:0.5 E5:1 | D5:0.5 F#5:0.5 A5:1 G5:0.5 F#5:0.5 D5:1 | ' +
        'C5:0.5 E5:0.5 G5:1 B5:0.5 A5:0.5 G5:1 | B4:0.5 D#5:0.5 F#5:1 B5:1 -:1 | ' +
        'E5:0.5 G5:0.5 B5:1 E6:0.5 D6:0.5 B5:1 | A5:0.5 C6:0.5 E6:1 D6:0.5 C6:0.5 A5:1 | ' +
        'G5:0.5 B5:0.5 D6:1 C6:0.5 B5:0.5 G5:1 | E5:1 B4:0.5 E5:0.5 E5:2',
    },
    {
      wave: 'triangle',
      volume: 0.3,
      score: bars(
        [
          'E2:0.5 E2:0.5 B2:0.5 E2:0.5',
          'D2:0.5 D2:0.5 A2:0.5 D2:0.5',
          'C2:0.5 C2:0.5 G2:0.5 C2:0.5',
          'B1:0.5 B1:0.5 F#2:0.5 B1:0.5',
          'E2:0.5 E2:0.5 B2:0.5 E2:0.5',
          'A1:0.5 A1:0.5 E2:0.5 A1:0.5',
          'G1:0.5 G1:0.5 D2:0.5 G1:0.5',
          'E2:0.5 E2:0.5 B2:0.5 E2:0.5',
        ],
        2,
      ),
    },
    {
      wave: 'square',
      volume: 0.03,
      score: bars(
        ['-:1 x:1', '-:1 x:1', '-:1 x:1', '-:1 x:1', '-:1 x:1', '-:1 x:1', '-:1 x:1', '-:1 x:1'],
        2,
      ),
    },
  ],
};
