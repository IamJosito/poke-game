import { repeat, Score } from '../track';

/** Slow and glad with a touch of mystery, while choosing where to go */
export const idle: Score = {
  bpm: 84,
  voices: [
    {
      wave: 'triangle',
      volume: 0.26,
      score:
        'E4:1 G4:1 C5:1 B4:0.5 G4:0.5 | D4:1 F4:1 Bb4:2 | E4:1 G4:1 C5:1 D5:1 | C5:2 Ab4:2 | ' +
        'G4:1 C5:1 E5:1.5 D5:0.5 | C5:1 A4:1 E4:2 | F4:1 A4:1 B4:1 D5:1 | C5:3 -:1',
    },
    {
      wave: 'sine',
      volume: 0.32,
      score:
        'C3:2 G3:2 | Bb2:2 F3:2 | C3:2 G3:2 | F2:2 F3:2 | ' +
        'C3:2 G3:2 | A2:2 E3:2 | D3:2 G2:2 | C3:2 G3:2',
    },
    // A twinkle at the end of every other bar
    { wave: 'sine', volume: 0.05, score: repeat('-:4 -:3 G5:0.5 C6:0.5', 4) },
  ],
};
