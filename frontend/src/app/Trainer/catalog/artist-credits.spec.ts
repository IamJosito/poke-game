import { artistCredits } from './artist-credits';
import { TRAINER_SPRITES } from './catalog';
import { RIVAL_SPRITES } from './rivals';

describe('artistCredits', () => {
  it('credits every artist with all their sprites, those of the rivals too', () => {
    const credits = artistCredits();
    const credited = [...TRAINER_SPRITES, ...RIVAL_SPRITES].filter(({ artist }) => artist);

    expect(credits.reduce((sum, { sprites }) => sum + sprites.length, 0)).toBe(credited.length);
    for (const { id, artist } of credited) {
      expect(credits.find((credit) => credit.artist === artist)!.sprites).toContain(id);
    }
    expect(credits.map(({ artist, sprites }) => `${artist}: ${sprites.length}`)).toMatchSnapshot();
  });
});
