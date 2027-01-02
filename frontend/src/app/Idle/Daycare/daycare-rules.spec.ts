import { loadBreeding } from '../../catalog/breeding';
import { boxed } from '../../testing/daycare-setup';
import { refusalOf } from './daycare-rules';

describe('refusalOf', () => {
  it.each([
    ['a legendary', boxed(1, 144), null, 'legendary'],
    ['a species with no eggs', boxed(1, 201), null, 'cannot-breed'],
    ['a baby', boxed(1, 172, { gender: 'female' }), null, 'baby'],
    ['one at the daycare', boxed(1, 25, { working: true, atDaycare: true }), null, 'daycare'],
    ['one on the farm', boxed(1, 25, { working: true }), null, 'farm'],
    ['one of the team', boxed(1, 25, { teamSlot: 0 }), null, 'team'],
    ['a reserved one', boxed(1, 25, { reserved: true }), null, 'reserved'],
    ['a second Ditto', boxed(1, 132), boxed(2, 132), 'two-ditto'],
    ['one without gender', boxed(1, 81), boxed(2, 25, { gender: 'male' }), 'genderless'],
    [
      'the same sex',
      boxed(1, 25, { gender: 'male' }),
      boxed(2, 25, { gender: 'male' }),
      'same-gender',
    ],
    [
      'another egg group',
      boxed(1, 147, { gender: 'male' }),
      boxed(2, 25, { gender: 'female' }),
      'no-common-group',
    ],
    ['one that fits', boxed(1, 130, { gender: 'male' }), boxed(2, 6, { gender: 'female' }), null],
    ['one without gender chosen first', boxed(1, 81), null, null],
  ])('judges %s', async (_, copy, other, expected) => {
    expect(refusalOf(await loadBreeding(), copy, other)).toBe(expected);
  });
});
