/** A material or a recipe item the trainer has */
export type WorkshopItem = { itemId: string; quantity: number };

/** Response of `GET /api/workshop`; only what there is some of is listed */
export type Workshop = {
  materials: WorkshopItem[];
  recipeItems: WorkshopItem[];
  /** Balls whose recipe can be crafted */
  unlockedRecipes: string[];
};

/** A slot of the crafting table with units of one material */
export type GridSlot = { itemId: string; quantity: number };

/** What crafting made: [units] balls in [crafts] crafts, [total] of them now */
export type Crafted = {
  ballId: string;
  crafts: number;
  units: number;
  total: number;
  /** How many of the crafts spent no materials, with the master workshop */
  free?: number;
};
