import { bars, Score } from '../track';

/** Jaunty, like the Poké Marts of the games: a hopping bass and chords off the beat */
export const shop: Score = {
  bpm: 120,
  voices: [
    {
      wave: 'square',
      volume: 0.11,
      score:
        'A4:0.5 C5:0.5 F5:1 -:0.5 F5:0.5 E5:0.5 D5:0.5 | C5:1 A4:0.5 C5:0.5 F5:1 A5:1 | ' +
        'G5:0.5 F5:0.5 D5:1 -:0.5 D5:0.5 F5:1 | E5:0.5 F5:0.5 G5:1 C5:2 | ' +
        'A4:0.5 C5:0.5 F5:1 -:0.5 F5:0.5 G5:0.5 A5:0.5 | A5:1 F5:0.5 D5:0.5 A5:1 G5:1 | ' +
        'Bb5:0.5 A5:0.5 G5:1 E5:0.5 F5:0.5 G5:1 | F5:1 C5:0.5 A4:0.5 F4:1 -:1',
    },
    {
      wave: 'triangle',
      volume: 0.3,
      score: bars(
        [
          'F2:0.5 -:0.5 C3:0.5 -:0.5',
          'F2:0.5 -:0.5 C3:0.5 -:0.5',
          'Bb2:0.5 -:0.5 F3:0.5 -:0.5',
          'C3:0.5 -:0.5 G2:0.5 -:0.5',
          'F2:0.5 -:0.5 C3:0.5 -:0.5',
          'D3:0.5 -:0.5 A2:0.5 -:0.5',
          'G2:0.5 -:0.5 C3:0.5 -:0.5',
          'F2:0.5 -:0.5 C3:0.5 -:0.5',
        ],
        2,
      ),
    },
    {
      wave: 'square',
      volume: 0.04,
      score: bars(
        [
          '-:0.5 A4:0.5',
          '-:0.5 A4:0.5',
          '-:0.5 Bb4:0.5',
          '-:0.5 G4:0.5',
          '-:0.5 A4:0.5',
          '-:0.5 F4:0.5',
          '-:0.5 Bb4:0.5',
          '-:0.5 A4:0.5',
        ],
        4,
      ),
    },
  ],
};
