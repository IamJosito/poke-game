import { bars, repeat, Score } from '../track';

/** Busy, with a hammer and a ratchet working along */
export const workshop: Score = {
  bpm: 138,
  voices: [
    {
      wave: 'square',
      volume: 0.09,
      score:
        'A4:0.5 B4:0.5 C5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 A4:0.5 | ' +
        'C5:0.5 D5:0.5 E5:0.5 A5:0.5 G5:1 E5:1 | F#5:0.5 E5:0.5 D5:0.5 F#5:0.5 A5:1 F#5:1 | ' +
        'E5:1 C5:0.5 D5:0.5 E5:1 -:1 | F5:0.5 E5:0.5 C5:0.5 A4:0.5 F5:1 C5:1 | ' +
        'G5:0.5 F5:0.5 D5:0.5 B4:0.5 G5:1 D5:1 | G#4:0.5 B4:0.5 E5:0.5 G#5:0.5 B5:1 G#5:1 | ' +
        'A5:1 E5:0.5 C5:0.5 A4:1 -:1',
    },
    {
      wave: 'triangle',
      volume: 0.28,
      score: bars(
        [
          'A2:0.5 E3:0.5',
          'A2:0.5 E3:0.5',
          'D3:0.5 A3:0.5',
          'A2:0.5 E3:0.5',
          'F2:0.5 C3:0.5',
          'G2:0.5 D3:0.5',
          'E2:0.5 B2:0.5',
          'A2:0.5 E3:0.5',
        ],
        4,
      ),
    },
    // The hammer on the anvil
    {
      wave: 'triangle',
      volume: 0.08,
      score: repeat('-:1 E7:0.25 -:0.75 E7:0.25 -:0.25 E7:0.25 -:1.25', 8),
    },
    // The ratchet
    { wave: 'noise', volume: 0.04, score: repeat('-:2 x:0.25 x:0.25 x:0.25 x:0.25 -:1', 8) },
  ],
};
