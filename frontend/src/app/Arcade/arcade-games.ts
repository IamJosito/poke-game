import { TranslationKey } from '../i18n/translations';
import type { Minigame } from '../Minigames/wild-encounter';

export type ArcadeGame = {
  id: Minigame;
  nameKey: TranslationKey;
  /** Colour behind its picture on the list */
  color: string;
};

/** The minigames of the arcade: its list and the picker of its ranking come from here */
export const ARCADE_GAMES: readonly ArcadeGame[] = [
  { id: 'circle', nameKey: 'arcade.circle', color: '#cf2a41' },
  { id: 'memory', nameKey: 'memory.title', color: '#7a55d6' },
  { id: 'reflex', nameKey: 'reflex.title', color: '#1f8f5a' },
  { id: 'battle', nameKey: 'arcade.battle', color: '#2a5cb8' },
];

export function arcadeGameName(game: Minigame): TranslationKey {
  return ARCADE_GAMES.find(({ id }) => id === game)!.nameKey;
}
