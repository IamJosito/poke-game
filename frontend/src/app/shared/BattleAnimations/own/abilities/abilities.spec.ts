import catalog from '../../../../catalog/common.json';
import { MOVE_SOUNDS } from '../../../../sound/move-sounds';
import { Fighter, frameAt, OwnMove, SCENERY } from '../frame';
import type { Figure } from '../figures';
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

/** Those that already have their rules in the battles, but no Pokémon until generation 2 comes */
const NO_POKEMON_YET = [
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
];

/**
 * Those of the Pokémon of the next generations, drawn but not switched on: nobody has them yet. Each
 * one leaves this list when its rules come to the game
 */
const NOT_ON_YET = [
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

/** Where the Pokémon of a battle are at 1024 × 476: the rival, by the measures of `.foe` */
const YOU: Fighter = { x: 128, y: 172, h: 124, foot: 234, mx: 166, my: 136, k: 1.24 };
const RIVAL: Fighter = { x: 379, y: 85.7, h: 91.5, foot: 131.5, mx: 348, my: 80, k: 0.92 };

/**
 * What some draw over the scene that is not an icon, by its figure or as lines (`ln`): what falls
 * from the sky, what flies up until it is lost, rays, and a sight that closes in
 */
const NOT_ICONS: Record<string, (Figure | 'ln' | 'sun')[]> = {
  drought: ['sun'],
  'dry-skin': ['gota'],
  damp: ['gota'],
  moxie: ['estrella'],
  'sheer-force': ['piedra'],
  sniper: ['ln'],
  'snow-cloak': ['copo'],
  illuminate: ['ln'],
  regenerator: ['ln'],
  hydration: ['gota'],
  'rain-dish': ['ln'],
  pressure: ['ln'],
  drizzle: ['ln'],
  'sand-stream': ['bola'],
  'flower-gift': ['petalo'],
  'snow-warning': ['bola', 'copo'],
};
/**
 * In `flower-gift` and `moxie` the icon has the figure of what flies, but bigger. What is almost gone
 * does not count
 */
const isIcon = (id: string, figure: Figure, r: number): boolean =>
  r > 2 && (!NOT_ICONS[id]?.includes(figure) || (['flower-gift', 'moxie'].includes(id) && r > 7));

const asDesigned = (abilities: [string, OwnMove][]) =>
  abilities.map(
    ([id, { duration, sounds }]) =>
      `${id} ${duration}: ${sounds.map(([at, sound]) => `${sound} ${at}`).join(', ')}`,
  );

describe('the own animations of the abilities', () => {
  it('are those of every ability of the game that does something, and each one sounds', () => {
    const known = Object.keys(catalog.abilities).filter((id) => !WAITING.includes(id));
    expect(known).toHaveLength(105);
    expect(Object.keys(ABILITIES).sort()).toEqual(
      [...known, ...NO_POKEMON_YET, ...NOT_ON_YET].sort(),
    );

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
    expect(waiting).toHaveLength(38);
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

  it.each(Object.keys(ABILITIES))(
    'keeps the icons of %s inside the scene, whoever has it',
    (id) => {
      const cut: string[] = [];
      const { draw, duration } = (ABILITIES as Record<string, OwnMove>)[id];
      for (const places of [
        { attacker: RIVAL, defender: YOU, dir: -1 },
        { attacker: YOU, defender: RIVAL, dir: 1 },
      ] as const) {
        for (let t = 0; t <= duration; t += 1 / 60) {
          const { gl, sun, ln, fire } = frameAt(draw, t, { w: 512, h: 238, ...places }).front;
          const tops = [
            ...gl.filter(([k, , , r]) => isIcon(id, k, r)).map(([, , y, r]) => y - r),
            ...(NOT_ICONS[id]?.includes('sun') ? [] : sun.map(([, y, r]) => y - r * 1.95)),
            ...(NOT_ICONS[id]?.includes('ln')
              ? []
              : ln.flatMap(([points, w]) => points.map(([, y]) => y - w / 2))),
            // The V of Victory Star is made of flames
            ...(id === 'victory-star' ? fire.map(([, y, r]) => y - r) : []),
          ];
          if (tops.some((top) => top < 0)) cut.push(`${places.dir} ${t.toFixed(2)}`);
        }
      }

      expect(cut).toEqual([]);
    },
  );

  it('leave the icons of your Pokémon, and those that fit, where the design has them', () => {
    const icon = (attacker: Fighter) => {
      const place = { w: 512, h: 238, attacker, defender: YOU, dir: 1 } as const;
      return frameAt(ABILITIES['victory-star'].draw, 0.7, place).front.gl[0][2] - attacker.y;
    };

    expect(icon(YOU)).toBeCloseTo(-124 + Math.sin(0.7 * 7) * 2);
    expect(icon(RIVAL)).toBeGreaterThan(icon(YOU));
  });
});
