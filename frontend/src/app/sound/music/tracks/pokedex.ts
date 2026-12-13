import { Score } from '../track';

/** Calm and glad, for browsing the Pokédex: it never climbs high */
export const pokedex: Score = {
  bpm: 104,
  voices: [
    {
      wave: 'triangle',
      volume: 0.3,
      score:
        'E4:1 G4:1 C5:1.5 B4:0.5 | A4:1 C5:1 E5:2 | F4:1 A4:1 C5:1.5 D5:0.5 | B4:1.5 A4:0.5 G4:2 | ' +
        'E4:1 G4:1 C5:1 E5:1 | D5:1.5 C5:0.5 A4:2 | A4:1 C5:1 B4:1 D5:1 | C5:3 -:1',
    },
    {
      wave: 'sine',
      volume: 0.3,
      score:
        'C3:1 G3:1 E3:1 G3:1 | A2:1 E3:1 C3:1 E3:1 | F2:1 C3:1 A2:1 C3:1 | G2:1 D3:1 B2:1 D3:1 | ' +
        'C3:1 G3:1 E3:1 G3:1 | A2:1 E3:1 C3:1 E3:1 | F2:1 C3:1 G2:1 D3:1 | C3:1 G3:1 C3:2',
    },
  ],
};
