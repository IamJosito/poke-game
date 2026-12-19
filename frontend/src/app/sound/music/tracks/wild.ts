import { bars, repeat, Score } from '../track';

/** Against a wild Pokémon: quick and restless */
export const wild: Score = {
  bpm: 168,
  voices: [
    {
      wave: 'square',
      volume: 0.09,
      score:
        'A5:0.5 E5:0.5 A5:0.5 C6:0.5 B5:1 G5:1 | A5:0.5 E5:0.5 A5:0.5 D6:0.5 C6:1 A5:1 | ' +
        'F5:0.5 A5:0.5 C6:1 E6:0.5 D6:0.5 C6:1 | B5:1 G#5:1 E5:1 -:0.5 G#5:0.5 | ' +
        'A5:0.5 C6:0.5 E6:1 D6:0.5 C6:0.5 B5:1 | C6:0.5 E6:0.5 G6:1 F6:0.5 E6:0.5 D6:1 | ' +
        'F6:1 E6:0.5 D6:0.5 C6:1 A5:1 | G#5:1 B5:1 E6:1 -:1',
    },
    {
      wave: 'sawtooth',
      volume: 0.09,
      score: bars(
        [
          'A2:0.5 A3:0.5',
          'A2:0.5 A3:0.5',
          'F2:0.5 F3:0.5',
          'E2:0.5 E3:0.5',
          'A2:0.5 A3:0.5',
          'C2:0.5 C3:0.5',
          'D2:0.5 D3:0.5',
          'E2:0.5 E3:0.5',
        ],
        4,
      ),
    },
    { wave: 'noise', volume: 0.045, score: repeat('x:0.5 x:0.25 x:0.25 x:0.5 x:0.5', 16) },
  ],
};
