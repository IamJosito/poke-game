/** Sprites bundled with the app in `public/assets/trainers` (not hotlinked) */
export const TRAINER_SPRITES_URL = '/assets/trainers';

/** Sprite of the trainers who never chose one */
export const DEFAULT_SPRITE_ID = 'red';

export function trainerSpriteUrl(id: string): string {
  return `${TRAINER_SPRITES_URL}/${id}.png`;
}

/** `red-gen1rb` is shown as `Red Gen1rb` */
export function trainerSpriteName(id: string): string {
  return id
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
