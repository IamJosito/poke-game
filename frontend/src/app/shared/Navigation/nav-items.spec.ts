import { ADVENTURE_ITEMS, HOME_ITEM, isCurrent, isInside, tabOf } from './nav-items';

describe('navigation', () => {
  it('knows when an address is a page or inside it, ignoring the query', () => {
    expect(isInside('/', '/')).toBe(true);
    expect(isInside('/shop?section=card', '/')).toBe(false);
    expect(isInside('/idle/farm', '/idle')).toBe(true);
    expect(isInside('/idler', '/idle')).toBe(false);
    expect(isInside('/shop?section=card#top', '/shop')).toBe(true);
  });

  it.each([
    ['/battles', 'nav.battles'],
    ['/battles/trainers', 'nav.battles'],
    ['/battle', 'nav.battles'],
    ['/battle?mode=story&zone=costa', 'nav.battles'],
    ['/battle?zone=costa&mode=arcade', 'nav.arcade'],
    ['/battle?mode=arcade#top', 'nav.arcade'],
    ['/battle?mode=gym&leader=misty', 'nav.leaders'],
    ['/battle?mode=league', 'nav.leaders'],
    ['/battle?mode=tournament', 'nav.battles'],
    ['/leaders', 'nav.leaders'],
    ['/leaders/misty/team', 'nav.leaders'],
    ['/minigames', 'nav.battles'],
    ['/idle/farm', 'nav.gathering'],
  ])('marks at %s the item %s, and only that', (url, label) => {
    expect(
      ADVENTURE_ITEMS.filter((item) => isCurrent(url, item)).map((item) => item.label),
    ).toEqual([label]);
  });

  it('gives each address its tab of the bar of a phone', () => {
    expect(tabOf('/')).toBe('home');
    expect(tabOf('/starter')).toBe('home');
    expect(isCurrent('/starter', HOME_ITEM)).toBe(true);
    expect(isCurrent('/box', HOME_ITEM)).toBe(false);
    expect(tabOf('/minigames')).toBe('adventure');
    expect(tabOf('/idle/mine')).toBe('adventure');
    expect(tabOf('/battle?mode=story')).toBe('adventure');
    expect(tabOf('/leaders')).toBe('adventure');
    expect(tabOf('/battles/wild')).toBe('adventure');
    expect(tabOf('/box')).toBe('pokemon');
    expect(tabOf('/card')).toBe('pokemon');
    expect(tabOf('/workshop')).toBe('resources');
    expect(tabOf('/settings')).toBe('more');
    expect(tabOf('/admin/users')).toBe('more');
    expect(tabOf('/reputation')).toBe('more');
    expect(tabOf('/friends/teams/3')).toBe('more');
    expect(tabOf('/nowhere')).toBeNull();
  });
});
