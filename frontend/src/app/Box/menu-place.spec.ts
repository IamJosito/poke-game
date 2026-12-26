import { MENU_HEIGHT, MENU_WIDTH, menuPlace } from './menu-place';

const edges = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe('menuPlace', () => {
  const host = edges(230, 130, 1024, 580);
  const view = edges(206, 60, 1074, 740);

  it('goes at the right of the Pokémon', () => {
    expect(menuPlace(edges(350, 280, 100, 80), host, view)).toEqual({ left: 228, top: 150 });
  });

  it('goes at its left when it does not fit at the right', () => {
    const place = menuPlace(edges(1140, 180, 100, 80), host, view);
    expect(place).toEqual({ left: 1140 - 8 - MENU_WIDTH - 230, top: 50 });
  });

  it('goes up when it would leave the page by the bottom', () => {
    const place = menuPlace(edges(350, 700, 100, 80), host, view);
    expect(place.top + host.top + MENU_HEIGHT).toBe(view.bottom - 8);
  });

  describe('on a narrow screen, where it fits at no side', () => {
    const phone = edges(12, 100, 366, 700);
    const page = edges(0, 60, 390, 700);

    it('goes under the Pokémon, inside the page', () => {
      expect(menuPlace(edges(140, 300, 55, 55), phone, page)).toEqual({ left: 128, top: 263 });
      // Moved to the left, as it would leave by the right
      expect(menuPlace(edges(200, 300, 55, 55), { ...phone, left: 12 }, page).left).toBe(
        phone.right - MENU_WIDTH - phone.left,
      );
    });

    it('goes over it near the bottom', () => {
      const place = menuPlace(edges(140, 600, 55, 55), phone, page);
      expect(place.top + phone.top + MENU_HEIGHT).toBe(600 - 8);
    });
  });
});
