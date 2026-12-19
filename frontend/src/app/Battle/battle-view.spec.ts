import { memberOf } from '../testing/battle';
import { battleSprite, expPercent, genderSign, hpColor, moveColors, statRows } from './battle-view';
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

  it('colours the HP bar and fills the experience one', () => {
    expect([1, 0.5, 0.2].map(hpColor)).toEqual(['#3cc46a', '#efb51c', '#e8483a']);
    expect([expPercent(85, 15), expPercent(0, 0)]).toEqual([85, 0]);
  });

  it('tells the gender, the colours of a move and the stats that go up', () => {
    expect([
      genderSign(memberOf()),
      genderSign(memberOf({ gender: 'female' })),
      genderSign(memberOf({ gender: null })),
    ]).toEqual(['♂', '♀', '']);
    expect([
      moveColors('fire'),
      moveColors('water'),
      statRows(statsOf(20), statsOf(22)),
    ]).toMatchSnapshot();
  });
});
