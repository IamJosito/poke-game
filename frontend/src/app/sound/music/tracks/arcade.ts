import { bars, repeat, Score } from '../track';

/** A solemn march, like walking into the Pokémon League */
export const arcade: Score = {
  bpm: 126,
  voices: [
    {
      wave: 'sawtooth',
      volume: 0.09,
      score:
        'D5:1.5 D5:0.5 A5:2 | Bb5:1.5 A5:0.5 F5:2 | E5:1 G5:1 C6:1.5 Bb5:0.5 | A5:3 -:1 | ' +
        'D5:1.5 F5:0.5 A5:1 D6:1 | D6:1.5 C6:0.5 Bb5:2 | D6:1 C6:0.5 Bb5:0.5 C6:1 E6:1 | ' +
        'D6:3 -:1',
    },
    {
      wave: 'triangle',
      volume: 0.18,
      score: 'F4:4 | F4:4 | G4:4 | E4:4 | F4:4 | G4:4 | F4:2 G4:2 | F4:4',
    },
    {
      wave: 'square',
      volume: 0.1,
      score: bars(
        [
          'D2:0.75 D2:0.25',
          'Bb2:0.75 Bb2:0.25',
          'C3:0.75 C3:0.25',
          'A2:0.75 A2:0.25',
          'D2:0.75 D2:0.25',
          'G2:0.75 G2:0.25',
          'Bb2:0.75 C3:0.25',
          'D2:0.75 A2:0.25',
        ],
        4,
      ),
    },
    // Kettle drums
    { wave: 'noise', volume: 0.05, score: repeat('x:0.5 x:0.25 x:0.25 x:1 x:0.5 x:0.5 x:1', 8) },
  ],
};
