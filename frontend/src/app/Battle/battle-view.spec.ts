import { loadWholeCatalog } from '../testing/catalog';
import { battleOf, memberOf } from '../testing/battle';
import {
  battleSprite,
  expPercent,
  genderSign,
  hpClass,
  likelyAbilities,
  likelyMoves,
  spriteOf,
  statRows,
} from './battle-view';
import { statsOf } from '../testing/battle';

describe('battle view', () => {
  it('uses the animated sprites of Black and White while they exist', () => {
    expect([
      battleSprite(25),
      battleSprite(25, { back: true }),
      battleSprite(25, { back: true, shiny: true }),
      battleSprite(650),
      battleSprite(650, { shiny: true }),
    ]).toMatchSnapshot();
  });

  it('draws a Pokémon as it is seen: turned into another one, in disguise or in another form', () => {
    const look = { pokemonId: 6, shiny: true };
    const all = [
      memberOf({ sprite: '10013' }),
      memberOf({ sprite: '10013', disguise: look }),
      memberOf({ disguise: { ...look, sprite: '493-fire' }, transformedInto: look }),
      memberOf({ disguise: { ...look, sprite: '493-fire' } }),
    ];
    expect(all.map((member) => spriteOf(member, { back: true }))).toMatchSnapshot();
    expect(spriteOf(all[1], { plain: true })).not.toContain('shiny');
  });

  it('knows the moves of the player and guesses those of the rival', async () => {
    const battle = battleOf({
      player: { active: 0, members: [memberOf()] },
      rival: { active: 0, members: [memberOf({ pokemonId: 37, level: 12, moves: [] })] },
    });

    const moves = likelyMoves(battle, await loadWholeCatalog());

    expect(moves.slice(0, 4)).toEqual(['scratch', 'growl', 'ember', 'smokescreen']);
    expect(moves.slice(4)).toContain('ember');
    expect(moves).not.toContain('flamethrower');
  });

  it('guesses the abilities of both sides by their species', async () => {
    const battle = battleOf({
      player: { active: 0, members: [memberOf()] },
      rival: { active: 0, members: [memberOf({ pokemonId: 37 }), memberOf({ pokemonId: 9999 })] },
    });

    expect(likelyAbilities(battle, await loadWholeCatalog())).toEqual([
      'blaze',
      'solar-power',
      'flash-fire',
      'drought',
    ]);
  });

  it('colours the HP bar and fills the experience one', () => {
    expect([1, 0.5, 0.2].map(hpClass)).toEqual(['pg-gr', '', 'pg-rd']);
    expect([expPercent(85, 15), expPercent(0, 0)]).toEqual([85, 0]);
  });

  it('tells the gender, the colours of a move and the stats that go up', () => {
    expect([
      genderSign(memberOf()),
      genderSign(memberOf({ gender: 'female' })),
      genderSign(memberOf({ gender: null })),
    ]).toEqual(['♂', '♀', '']);
    expect([statRows(statsOf(20), statsOf(22))]).toMatchSnapshot();
  });
});
