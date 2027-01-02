/** The places of the Camp, none until it is bought, and who is in them */
export type Camp = {
  slots: number;
  members: { place: number; copyId: number }[];
};

/** What one of the Camp got in a battle; `pokemonId` is what it was before it */
export type CampGrowth = {
  copyId: number;
  pokemonId: number;
  shiny: boolean;
  nickname: string | null;
  gained: number;
  fromLevel: number;
  level: number;
  evolvedTo?: number;
  shed?: number;
};
