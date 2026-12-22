import { friendMenuTop } from './friend-menu-place';

describe('friendMenuTop', () => {
  const panel = { top: 62, bottom: 800 };

  it('goes under the row, from the top of the panel', () => {
    expect(friendMenuTop({ top: 375, bottom: 437 }, 302, panel)).toBe(377);
  });

  it('goes over the row when it does not fit under', () => {
    expect(friendMenuTop({ top: 544, bottom: 606 }, 302, panel)).toBe(172);
  });

  it('stays inside a panel with no room on either side', () => {
    expect(friendMenuTop({ top: 200, bottom: 262 }, 700, panel)).toBe(0);
  });
});
