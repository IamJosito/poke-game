/// <reference types="node" />
import { existsSync, readdirSync } from 'node:fs';
import { RivalRegion } from '../../models/trainer.model';
import { findSprite, TRAINER_SPRITES } from './catalog';
import {
  CHAMPIONS,
  ELITE_FOUR,
  findChampion,
  findEliteFour,
  findGymLeader,
  findNpc,
  GYM_LEADERS,
  leagueFace,
  NPC_RIVALS,
  RIVAL_SPRITES,
  rivalSpriteUrl,
} from './rivals';

const REGIONS: RivalRegion[] = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova'];

const categories = new Map(
  [...TRAINER_SPRITES, ...RIVAL_SPRITES].map(({ id, category }) => [id, category]),
);

function expectSprite(id: string, category: string) {
  expect(categories.get(id), id).toBe(category);
  expect(existsSync(`public${rivalSpriteUrl(id)}`), id).toBe(true);
}

describe('rivals', () => {
  it('have the 40 gym leaders, one for each badge and region', () => {
    expect(GYM_LEADERS.map(({ region, medal }) => `${region} ${medal}`)).toEqual(
      REGIONS.flatMap((region) => [1, 2, 3, 4, 5, 6, 7, 8].map((medal) => `${region} ${medal}`)),
    );
    expect(new Set(GYM_LEADERS.map(({ id }) => id)).size).toBe(40);
    GYM_LEADERS.forEach(({ sprite }) => expectSprite(sprite, 'leader'));
    expect(
      GYM_LEADERS.map(({ name, type, sprite }) => `${name.es} / ${name.en}: ${type}, ${sprite}`),
    ).toMatchSnapshot();
  });

  it('have the Elite Four and the champion of every region', () => {
    for (const region of REGIONS) {
      const four = ELITE_FOUR.filter((member) => member.region === region);
      expect(new Set(four.map(({ id }) => id)).size, region).toBe(4);
      expect(CHAMPIONS.filter((champion) => champion.region === region)).toHaveLength(1);
    }
    expect(ELITE_FOUR).toHaveLength(20);
    expect(CHAMPIONS).toHaveLength(5);
    [...ELITE_FOUR, ...CHAMPIONS].forEach(({ sprite }) => expectSprite(sprite, 'leader'));
    expect(
      [...ELITE_FOUR, ...CHAMPIONS].map(
        ({ region, name, sprite }) => `${region}: ${name.es} / ${name.en}, ${sprite}`,
      ),
    ).toMatchSnapshot();
  });

  it('have the ten classes of nameless trainers', () => {
    expect(NPC_RIVALS.map(({ name }) => name.es)).toEqual([
      'Joven',
      'Cazabichos',
      'Montañero',
      'Karateka',
      'Anciano/a',
      'Policía',
      'Macarra',
      'Veterano',
      'Joven Promesa',
      'Ladrón',
    ]);
    for (const { name, sprites } of NPC_RIVALS) {
      expect(name.en).not.toBe('');
      expect(sprites.length).toBeGreaterThan(0);
      sprites.forEach((sprite) => expectSprite(sprite, 'npc'));
    }
  });

  it('are found by who they are', () => {
    expect(findGymLeader('tate-liza')!.name).toEqual({ es: 'Vito y Leti', en: 'Tate & Liza' });
    expect(findEliteFour('johto', 'bruno')!.sprite).toBe('bruno');
    expect(findEliteFour('hoenn', 'bruno')).toBeUndefined();
    expect(findChampion('sinnoh')!.name).toEqual({ es: 'Cintia', en: 'Cynthia' });
    expect(findNpc('BUG_CATCHER')!.sprites).toEqual(['bugcatcher']);
    expect(findNpc('missingno')).toBeUndefined();
  });

  it('are drawn with the place they have in their sprite and the type the server says', () => {
    for (const { id, region, box, sprite } of [...ELITE_FOUR, ...CHAMPIONS]) {
      const [left, top, width, height] = box;
      expect(left + width, `${region} ${id}`).toBeLessThanOrEqual(80);
      expect(top + height, `${region} ${id}`).toBeLessThanOrEqual(80);
      expect(width * height, sprite).toBeGreaterThan(0);
    }
    const bruno = leagueFace({ id: 'bruno', region: 'johto', type: 'fighting', champion: false });
    expect(bruno).toEqual({
      name: { es: 'Bruno', en: 'Bruno' },
      sprite: 'bruno',
      box: [5, 7, 65, 68],
      type: 'fighting',
    });
    const cynthia = { id: 'cynthia', region: 'sinnoh', type: null, champion: true };
    expect(leagueFace(cynthia)).toMatchObject({ sprite: 'cynthia', type: null, woman: true });
    // Someone a newer server has
    expect(leagueFace({ ...cynthia, champion: false }).name.en).toBe('cynthia');
  });

  it('reuse the sprites of the players and keep the rest in their own folder', () => {
    expect(rivalSpriteUrl('brock')).toBe('/assets/trainers/brock.png');
    expect(rivalSpriteUrl('erika')).toBe('/assets/trainers/rivals/erika.png');

    const files = readdirSync('public/assets/trainers/rivals').sort();
    expect(files).toEqual(RIVAL_SPRITES.map(({ id }) => `${id}.png`).sort());
    const used = new Set([
      ...[...GYM_LEADERS, ...ELITE_FOUR, ...CHAMPIONS].map(({ sprite }) => sprite),
      ...NPC_RIVALS.flatMap(({ sprites }) => sprites),
    ]);
    expect(RIVAL_SPRITES.filter(({ id }) => !used.has(id))).toEqual([]);
  });

  it('are never worn by a player', () => {
    const worn = new Set(TRAINER_SPRITES.map(({ id }) => id));

    expect(RIVAL_SPRITES.filter((sprite) => worn.has(sprite.id) || 'price' in sprite)).toEqual([]);
    expect(findSprite('erika').id).toBe('red');
  });
});
