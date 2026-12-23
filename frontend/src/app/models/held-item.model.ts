/** An item to hold the trainer has */
export type OwnedHeldItem = {
  /** Its PokeAPI item name */
  id: string;
  /** Units that nobody holds */
  quantity: number;
  /** The copies that hold one each */
  copyIds: number[];
};

/** Response of `GET /api/held-items`, in the order of the catalog */
export type OwnedHeldItems = { items: OwnedHeldItem[] };
