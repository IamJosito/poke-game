/** The items that are not held: once owned they count for the whole team while enabled */
export const GLOBAL_ITEM_IDS = ['exp-share', 'lucky-egg', 'amulet-coin'] as const;

export type GlobalItemId = (typeof GLOBAL_ITEM_IDS)[number];

export type GlobalItem = { id: GlobalItemId; owned: boolean; enabled: boolean };

/** Response of `GET /api/global-items` and of enabling one */
export type GlobalItems = { items: GlobalItem[] };
