/// <reference types="node" />
import { existsSync, readdirSync } from 'node:fs';
import { CARD_LAYOUTS } from '../../models/trainer.model';
import { DEFAULT_SPRITE_ID, trainerSpriteName } from '../../transformer/trainer.transformer';
import trainerSprites from './trainer-sprites.json';
import {
  CARD_STYLES,
  findCardStyle,
  SHINY_CARD_STYLE,
  findSoundStyle,
  SOUND_STYLES,
  soundStyleTape,
  findSprite,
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

  it('bundle 40 sprites: 20 free and 20 priced, 24 of them with an artist', () => {
    expect(TRAINER_SPRITES).toHaveLength(40);
    expect(TRAINER_SPRITES.filter(({ price }) => price === 0)).toHaveLength(20);
    expect(TRAINER_SPRITES.filter(({ artist }) => artist)).toHaveLength(24);
  });

  it('tell the leaders from the main characters', () => {
    const leaders = TRAINER_SPRITES.filter(({ category }) => category === 'leader');

    expect(leaders.map(({ id }) => id)).toEqual([
      'acerola',
      'brock',
      'cynthia',
      'diantha',
      'giovanni',
      'lance',
      'leon',
      'misty',
      'raihan',
    ]);
    expect(TRAINER_SPRITES.filter(({ category }) => category === 'main')).toHaveLength(31);
  });

  it('have a bundled PNG for every sprite and no PNG without a sprite', () => {
    const files = readdirSync('public/assets/trainers')
      .filter((file) => file.endsWith('.png'))
      .map((file) => file.slice(0, -'.png'.length))
      .sort();
    const ids = TRAINER_SPRITES.map(({ id }) => id).sort();

    expect(files).toEqual(ids);
    expect(ids.filter((id) => !existsSync(`public/assets/trainers/${id}.png`))).toEqual([]);
  });

  it('give away the characters of the games and some card styles', () => {
    expect(trainerSprites.defaultSpriteId).toBe(DEFAULT_SPRITE_ID);
    expect(TRAINER_SPRITES.filter(({ price }) => price === 0)).toMatchSnapshot();
    expect(CARD_STYLES).toMatchSnapshot();
  });

  it('list the seven designs, each one with a layout of its own', () => {
    expect(CARD_STYLES.map(({ id, layout, price }) => `${id}:${layout}:${price}`)).toEqual([
      'classic:classic:0',
      'journal:journal:2000',
      'passport:passport:3000',
      'pixel:pixel:4000',
      'league-pass:league-pass:5000',
      'hologram:hologram:6000',
      'collector:collector:8000',
    ]);
    expect([...CARD_STYLES, SHINY_CARD_STYLE].map(({ layout }) => layout)).toEqual([
      ...CARD_LAYOUTS,
    ]);
  });

  it('fall back to the defaults for unknown identifiers', () => {
    expect(findSprite('lyra').id).toBe('lyra');
    expect(findSprite('missingno').id).toBe('red');
    expect(findCardStyle('journal').id).toBe('journal');
    // The colours retired for the designs: whoever wore them sees the classic one
    for (const retired of ['ocean', 'forest', 'gold']) {
      expect(findCardStyle(retired).id).toBe('classic');
    }
    expect(findCardStyle('missingno').id).toBe('classic');
    expect(findCardStyle(null).id).toBe('classic');
  });

  it('name sprites after their file', () => {
    expect(trainerSpriteName('red-gen1rb')).toBe('Red Gen1rb');
  });

  it('have three sound packs, Aventura free and worn by default, each with its cassette', () => {
    expect(SOUND_STYLES.map(({ id, price }) => `${id} ${price}`)).toEqual([
      'aventura 0',
      'calma 5000',
      'neon 5000',
    ]);
    expect(findSoundStyle('neon').name.es).toBe('Neón');
    expect(findSoundStyle(null).id).toBe('aventura');
    expect(findSoundStyle('polka').id).toBe('aventura');
    expect(soundStyleTape('calma')).toBe('assets/sound/calma/tape.png');
    expect(SOUND_STYLES).toMatchSnapshot();
  });
});
