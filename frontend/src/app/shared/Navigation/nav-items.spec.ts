import { isInside, tabOf } from './nav-items';

describe('navigation', () => {
  it('knows when an address is a page or inside it, ignoring the query', () => {
    expect(isInside('/', '/')).toBe(true);
    expect(isInside('/shop?section=card', '/')).toBe(false);
    expect(isInside('/idle/farm', '/idle')).toBe(true);
    expect(isInside('/idler', '/idle')).toBe(false);
    expect(isInside('/shop?section=card#top', '/shop')).toBe(true);
  });

  it('gives each address its tab of the bar of a phone', () => {
    expect(tabOf('/')).toBe('home');
    expect(tabOf('/minigames')).toBe('adventure');
    expect(tabOf('/idle/mine')).toBe('adventure');
    expect(tabOf('/battle?mode=story')).toBe('adventure');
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
