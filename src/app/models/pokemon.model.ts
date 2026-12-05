export type Pokemon = {
  /** National Pokédex number */
  id: number;
  /** API identifier, e.g. `mr-mime` */
  name: string;
  displayName: string;
  /** Official artwork (PNG) */
  artworkUrl: string;
  /** Small front sprite (PNG) */
  spriteUrl: string;
};
