import catalog from '../../../../catalog/pokedex-catalog.json';
import { MOVE_SOUNDS } from '../../../../sound/move-sounds';
import { frameAt, OwnMove, SCENERY } from '../frame';
import { SCENERIES } from '../scenery';
import { ABILITIES } from './index';

/** Those of items, whose banner comes with that of the item, and those of double battles, which do nothing */
const WAITING = [
  'friend-guard',
  'frisk',
  'gluttony',
  'harvest',
  'healer',
  'pickup',
  'sticky-hold',
  'unburden',
  'unnerve',
];

/**
 * Those of the Pokémon of the next generations, drawn but not switched on: nobody has them yet. Each
 * one leaves this list when its rules and its data come to the game
 */
const NOT_ON_YET = [
  // Generation 2
  'contrary',
  'drizzle',
  'honey-gather',
  'huge-power',
  'light-metal',
  'magic-bounce',
  'magma-armor',
  'moody',
  'pickpocket',
  'plus',
  'prankster',
  'sand-stream',
  'sap-sipper',
  'shadow-tag',
  'speed-boost',
  'suction-cups',
  'super-luck',
  'telepathy',
  // Generation 3
  'air-lock',
  'color-change',
  'forecast',
  'heavy-metal',
  'minus',
  'normalize',
  'poison-heal',
  'protean',
  'pure-power',
  'rough-skin',
  'simple',
  'solid-rock',
  'stall',
  'storm-drain',
  'toxic-boost',
  'truant',
  'white-smoke',
  'wind-rider',
  'wonder-guard',
  // Generation 4
  'bad-dreams',
  'flare-boost',
  'flower-gift',
  'heatproof',
  'klutz',
  'motor-drive',
  'multitype',
  'sharpness',
  'slow-start',
  'snow-warning',
  // Generation 5
  'defeatist',
  'illusion',
  'iron-barbs',
  'mummy',
  'slush-rush',
  'teravolt',
  'turboblaze',
  'victory-star',
  'zen-mode',
];
const isOn = ([id]: [string, OwnMove]) => !NOT_ON_YET.includes(id);

const asDesigned = (abilities: [string, OwnMove][]) =>
  abilities.map(
    ([id, { duration, sounds }]) =>
      `${id} ${duration}: ${sounds.map(([at, sound]) => `${sound} ${at}`).join(', ')}`,
  );

describe('the own animations of the abilities', () => {
  it('are those of every ability of the game that does something, and each one sounds', () => {
    const known = Object.keys(catalog.abilities).filter((id) => !WAITING.includes(id));
    expect(known).toHaveLength(105);
    expect(Object.keys(ABILITIES).sort()).toEqual([...known, ...NOT_ON_YET].sort());

    for (const { duration, sounds } of Object.values<OwnMove>(ABILITIES)) {
      expect(sounds.length).toBeGreaterThan(0);
      for (const [at, sound] of sounds) {
        expect(MOVE_SOUNDS).toContain(sound);
        expect(at).toBeLessThan(duration);
      }
    }
  });

  it('last and sound as designed', () => {
    expect(asDesigned(Object.entries<OwnMove>(ABILITIES).filter(isOn))).toMatchSnapshot();
  });

  it('last and sound as designed those that are not on yet', () => {
    const waiting = Object.entries<OwnMove>(ABILITIES).filter((ability) => !isOn(ability));
    expect(waiting).toHaveLength(56);
    expect(asDesigned(waiting)).toMatchSnapshot();
  });

  it('leave the sun of Drought as it stays on the scene, whatever its size', () => {
    const { draw, duration } = ABILITIES.drought;
    const sun = frameAt(() => undefined, duration, SCENERY);
    SCENERIES.sun.draw(duration, 1, sun);
    const [x, y, r] = sun.front.sun[0];

    const wide = frameAt(draw, duration, SCENERY);
    expect(wide.front.sun).toEqual(sun.front.sun);
    expect(wide.back.ln).toEqual(sun.back.ln);
    expect(wide.wash).toEqual(sun.wash);

    // On a phone the scene is covered from side to side, and what does not fit is cut off
    const phone = frameAt(draw, duration, { ...SCENERY, w: 280, h: 476 });
    const [px, py, pr] = phone.front.sun[0];
    expect([px, py, pr]).toEqual([(280 - 1024) / 2 + x * 2, y * 2, r * 2]);
  });

  it.each([
    ['drizzle', 'rain'],
    ['sand-stream', 'sandstorm'],
    ['snow-warning', 'snow'],
  ] as const)('leave the weather of %s as it stays on the scene', (ability, weather) => {
    const { draw, duration } = ABILITIES[ability];
    const stays = frameAt(() => undefined, duration, SCENERY);
    SCENERIES[weather].draw(duration, 1, stays);

    const left = frameAt(draw, duration, SCENERY);

    expect([left.front, left.back]).toEqual([stays.front, stays.back]);
    expect([left.wash, left.dim]).toEqual([stays.wash, stays.dim]);
  });
});
