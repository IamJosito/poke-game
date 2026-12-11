import { Role } from './auth.model';

/** Response of `GET` and `POST /api/admin/confirm` */
export type AdminConfirmation = {
  /** ISO 8601 instant until when this session may use the panel; `null` when it may not */
  expiresAt: string | null;
};

/** An account in the list of the admin panel */
export type AdminUser = {
  id: number;
  username: string;
  role: Role;
};

/** Response of `GET /api/admin/users`: a page of accounts, the admin's own first */
export type AdminUsersPage = {
  users: AdminUser[];
  total: number;
};

/** The roles the panel can give; ADMIN is only given from the database */
export type AssignableRole = Exclude<Role, 'ADMIN'>;

/** Whether something is given to an account or taken from it */
export type AdminOperation = 'give' | 'remove';

/** The two currencies of a wallet, as the panel names them */
export type AdminCurrency = 'pokedollars' | 'shinyTokens';

/** Body of `POST /api/admin/users/{id}/items`; `itemId` is the PokeAPI name of a ball or berry */
export type AdminItemChange = {
  itemId: string;
  quantity: number;
  operation: AdminOperation;
};

/** Body of `POST /api/admin/users/{id}/money` */
export type AdminMoneyChange = {
  currency: AdminCurrency;
  quantity: number;
  operation: AdminOperation;
};

/**
 * What a change really did: nothing goes over the maximum nor under zero, so `applied` may be less
 * than asked for. `total` is what the account has after it.
 */
export type AdminChangeResult = {
  applied: number;
  total: number;
  max: number;
};

/** Body of `POST /api/admin/users/{id}/pokemon` */
export type AdminPokemonGift = {
  /** National Pokédex number, 1 to 151 */
  pokemonId: number;
  shiny: boolean;
};

export type AdminAction =
  | 'ROLE_CHANGED'
  | 'ITEM_GIVEN'
  | 'ITEM_REMOVED'
  | 'MONEY_GIVEN'
  | 'MONEY_REMOVED'
  | 'POKEMON_ADDED'
  | 'ALWAYS_SHINY_CHANGED'
  | 'UNLOCKED_ALL'
  | 'RESET_ALL';

/** One change of the history; only the fields of its action are there */
export type AdminHistoryEntry = {
  id: number;
  /** ISO 8601 instant */
  createdAt: string;
  adminName: string;
  targetName: string;
  action: AdminAction;
  itemId?: string | null;
  currency?: AdminCurrency | null;
  quantity?: number | null;
  pokemonId?: number | null;
  shiny?: boolean | null;
  enabled?: boolean | null;
  role?: Role | null;
};

/** Response of `GET /api/admin/history`: the newest first, and where the next page starts */
export type AdminHistoryPage = {
  entries: AdminHistoryEntry[];
  /** Pass it as `before` for the older ones; `null` when there are no more */
  nextBefore: string | number | null;
};

/** Filters of the history, by part of a name */
export type AdminHistoryFilter = {
  admin: string;
  target: string;
};
