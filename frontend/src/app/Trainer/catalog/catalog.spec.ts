import { DEFAULT_SPRITE_ID, trainerSpriteName } from '../../transformer/trainer.transformer';
import trainerSprites from './trainer-sprites.json';
import {
  artistCredits,
  CARD_STYLES,
  findCardStyle,
  findSprite,
  FREE_SPRITES,
  TRAINER_SPRITES,
} from './catalog';

describe('trainer catalogs', () => {
  it('list every sprite once, with an identifier the API accepts and a price', () => {
    const ids = TRAINER_SPRITES.map(({ id }) => id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => !/^[a-z0-9-]{1,64}$/.test(id))).toEqual([]);
    expect(TRAINER_SPRITES.filter(({ price }) => !Number.isInteger(price) || price < 0)).toEqual(
      [],
    );
  });

  it('give away the characters of the games and some card styles', () => {
    expect(trainerSprites.defaultSpriteId).toBe(DEFAULT_SPRITE_ID);
    expect(FREE_SPRITES).toMatchSnapshot();
    expect(CARD_STYLES).toMatchSnapshot();
  });

  it('fall back to the defaults for unknown identifiers', () => {
    expect(findSprite('lyra').id).toBe('lyra');
    expect(findSprite('missingno').id).toBe('red');
    expect(findCardStyle('ocean').id).toBe('ocean');
    expect(findCardStyle('missingno').id).toBe('classic');
    expect(findCardStyle(null).id).toBe('classic');
  });

  it('credit every artist with all their sprites', () => {
    const credits = artistCredits();
    const credited = TRAINER_SPRITES.filter(({ artist }) => artist);

    expect(credits.reduce((sum, { sprites }) => sum + sprites.length, 0)).toBe(credited.length);
    expect(credits.map(({ artist, sprites }) => `${artist}: ${sprites.length}`)).toMatchSnapshot();
  });

  it('name sprites after their file', () => {
    expect(trainerSpriteName('red-gen1rb')).toBe('Red Gen1rb');
  });
});
