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
export const TRAINER_SPRITES: readonly TrainerSprite[] = trainerSprites.sprites as TrainerSprite[];
export const CARD_STYLES: readonly CardStyle[] = cardStyles.styles as CardStyle[];
/** The colour themes of the app, in the order of the shop */
export const THEMES: readonly Theme[] = themes.themes as Theme[];
/** The packs of music and effects, in the order of the shop */
export const SOUND_STYLES: readonly SoundStyle[] = soundStyles.styles as SoundStyle[];
/**
 * The theme and the design of the shiny token shop, which its upgrade gives. They are apart from
 * the rest, as they are neither sold in the Shop nor given away.
 */
export const SHINY_STYLE_UPGRADE = 'iridescent-style';
export const SHINY_THEME = themes.shiny as Theme;
export const SHINY_CARD_STYLE = cardStyles.shiny as CardStyle;
export const SPRITES_SOURCE = { url: trainerSprites.source, notice: trainerSprites.notice };

const spritesById = new Map(TRAINER_SPRITES.map((sprite) => [sprite.id, sprite]));

export function findSprite(id: string): TrainerSprite {
  return spritesById.get(id) ?? spritesById.get(trainerSprites.defaultSpriteId)!;
}

/** The style [id]; one no longer sold, like the old colours, or unknown is the classic one */
export function findCardStyle(id: string | null): CardStyle {
  return (
    [...CARD_STYLES, SHINY_CARD_STYLE].find((style) => style.id === id) ??
    CARD_STYLES.find((style) => style.id === cardStyles.defaultStyleId)!
  );
}

/** The theme [id]; an unknown one, or none, is Kanto */
export function findTheme(id: string | null | undefined): Theme {
  const wanted = asThemeId(id) ?? DEFAULT_THEME_ID;
  return [...THEMES, SHINY_THEME].find((theme) => theme.id === wanted)!;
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
