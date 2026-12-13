const SPRITES_REPO_URL = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/';

/** The icon a new set starts with */
export const DEFAULT_SET_ICON = 'sprites:sprites/items/poke-ball.png';

/**
 * Where an icon not saved yet is seen: `game:<path>` is an image of the app and `sprites:<path>` one
 * of the PokeAPI sprites repository.
 */
export function iconSrc(icon: string): string {
  const cut = icon.indexOf(':');
  const path = icon.slice(cut + 1);
  return icon.slice(0, cut) === 'game' ? path : `${SPRITES_REPO_URL}${path}`;
}
