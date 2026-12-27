import { TRAINER_SPRITES } from './catalog';
import { RIVAL_SPRITES } from './rivals';

export type ArtistCredit = { artist: string; sprites: string[] };

/** Everyone who has to be credited, with their sprites; the most prolific first */
export function artistCredits(): ArtistCredit[] {
  const byArtist = new Map<string, string[]>();
  for (const { id, artist } of [...TRAINER_SPRITES, ...RIVAL_SPRITES]) {
    if (artist) {
      byArtist.set(artist, [...(byArtist.get(artist) ?? []), id]);
    }
  }
  return [...byArtist]
    .map(([artist, sprites]) => ({ artist, sprites }))
    .sort((a, b) => b.sprites.length - a.sprites.length || a.artist.localeCompare(b.artist));
}
