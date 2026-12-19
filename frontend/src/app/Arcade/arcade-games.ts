import { TranslationKey } from '../i18n/translations';
import type { Minigame } from '../Minigames/wild-encounter';

export type ArcadeGame = {
  id: Minigame;
  nameKey: TranslationKey;
};

/** The minigames of the arcade: its list and the picker of its ranking come from here */
export const ARCADE_GAMES: readonly ArcadeGame[] = [
  { id: 'circle', nameKey: 'arcade.circle' },
  { id: 'memory', nameKey: 'memory.title' },
  { id: 'reflex', nameKey: 'reflex.title' },
  { id: 'battle', nameKey: 'arcade.battle' },
];

export function arcadeGameName(game: Minigame): TranslationKey {
  return ARCADE_GAMES.find(({ id }) => id === game)!.nameKey;
}
