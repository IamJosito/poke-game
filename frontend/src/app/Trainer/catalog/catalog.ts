import {
  asSoundStyleId,
  asThemeId,
  CardStyle,
  DEFAULT_SOUND_STYLE_ID,
  DEFAULT_THEME_ID,
  SoundStyle,
  Theme,
  TrainerSprite,
} from '../../models/trainer.model';
import cardStyles from './card-styles.json';
import soundStyles from './sound-styles.json';
import themes from './themes.json';
import trainerSprites from './trainer-sprites.json';

/**
 * Local catalogs of what a trainer can wear, with the price of each item in the shop and
 * who made it. Free items can be used right away.
 */
export const TRAINER_SPRITES: readonly TrainerSprite[] = trainerSprites.sprites;
export const CARD_STYLES: readonly CardStyle[] = cardStyles.styles as CardStyle[];
/** The colour themes of the app, in the order of the shop */
export const THEMES: readonly Theme[] = themes.themes as Theme[];
/** The packs of music and effects, in the order of the shop */
export const SOUND_STYLES: readonly SoundStyle[] = soundStyles.styles as SoundStyle[];
export const SPRITES_SOURCE = { url: trainerSprites.source, notice: trainerSprites.notice };

const spritesById = new Map(TRAINER_SPRITES.map((sprite) => [sprite.id, sprite]));

export function findSprite(id: string): TrainerSprite {
  return spritesById.get(id) ?? spritesById.get(trainerSprites.defaultSpriteId)!;
}

/** The style [id]; one no longer sold, like the old colours, or unknown is the classic one */
export function findCardStyle(id: string | null): CardStyle {
  return (
    CARD_STYLES.find((style) => style.id === id) ??
    CARD_STYLES.find((style) => style.id === cardStyles.defaultStyleId)!
  );
}

/** The theme [id]; an unknown one, or none, is Kanto */
export function findTheme(id: string | null | undefined): Theme {
  const wanted = asThemeId(id) ?? DEFAULT_THEME_ID;
  return THEMES.find((theme) => theme.id === wanted)!;
}

/** The pack [id]; an unknown one, or none, is Aventura */
export function findSoundStyle(id: string | null | undefined): SoundStyle {
  const wanted = asSoundStyleId(id) ?? DEFAULT_SOUND_STYLE_ID;
  return SOUND_STYLES.find((style) => style.id === wanted)!;
}

/** The cassette that draws a pack */
export function soundStyleTape(id: string): string {
  return `assets/sound/${id}/tape.png`;
}

export type ArtistCredit = { artist: string; sprites: string[] };

/** Everyone who has to be credited, with their sprites; the most prolific first */
export function artistCredits(): ArtistCredit[] {
  const byArtist = new Map<string, string[]>();
  for (const { id, artist } of TRAINER_SPRITES) {
    if (artist) {
      byArtist.set(artist, [...(byArtist.get(artist) ?? []), id]);
    }
  }
  return [...byArtist]
    .map(([artist, sprites]) => ({ artist, sprites }))
    .sort((a, b) => b.sprites.length - a.sprites.length || a.artist.localeCompare(b.artist));
}
