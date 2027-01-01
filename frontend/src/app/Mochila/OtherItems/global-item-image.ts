import { GlobalItemId } from '../../models/global-item.model';

const SPRITES_URL = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items';

/** The picture of PokeAPI of a global item */
export function globalItemImage(id: GlobalItemId): string {
  return `${SPRITES_URL}/${id}.png`;
}
