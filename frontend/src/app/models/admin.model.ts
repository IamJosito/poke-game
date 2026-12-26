import { PriceKind, PriceType } from './price.model';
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

/** Response of `GET /api/admin/users/{id}/items`: the ids of the items to hold but the berries */
export type AdminOwnedObjects = { objects: string[] };

/** The roles the panel can give; ADMIN is only given from the database */
export type AssignableRole = Exclude<Role, 'ADMIN'>;

/** Whether something is given to an account or taken from it */
export type AdminOperation = 'give' | 'remove';

/** The two currencies of a wallet, as the panel names them */
export type AdminCurrency = 'pokedollars' | 'shinyTokens';

/**
 * One line of a batch: an item (a ball, a berry, a Workshop item or an item to hold), a currency or a Pokémon.
 * Exactly one of `itemId`, `currency` and `pokemonId` is there.
 */
export type AdminResource = {
  itemId?: string | null;
  currency?: AdminCurrency | null;
  /** National Pokédex number, 1 to 151 */
  pokemonId?: number | null;
  /** Only with a Pokémon */
  shiny?: boolean | null;
  /** Only with a Pokémon that is given, 2 to 100; lines with another level are other lines */
  level?: number | null;
  quantity: number;
} & Partial<PokemonDetails>;

/**
 * What an admin chooses of a Pokémon to give besides its species, shininess and level; whatever is
 * missing is left as the game would generate it. It is only there with a Pokémon that is given.
 */
export type PokemonDetails = {
  /** Experience in the level, 0 up to what is missing to level up */
  experience: number | null;
  gender: 'male' | 'female' | null;
  nickname: string | null;
  /** Id of the nature, in lowercase English */
  nature: string | null;
  ability: string | null;
  /** 4 places with a move id or `null`, at least one of them a move */
  moves: (string | null)[] | null;
  /** Stat points in the order hp, attack, defense, specialAttack, specialDefense, speed */
  points: number[] | null;
  /** An item to hold, a berry too; an item the account already has does not come again */
  heldItem: string | null;
};

/** Body of `POST /api/admin/users/{id}/pokemon`: a Pokémon, or `quantity` copies of it */
export type GivePokemonRequest = Partial<PokemonDetails> & {
  pokemonId: number;
  shiny: boolean;
  level: number;
  quantity: number;
};

/** Body of `POST /api/admin/users/{id}/batch` */
export type AdminBatch = {
  operation: AdminOperation;
  resources: AdminResource[];
};

/**
 * What a batch really did: nothing goes over the maximum nor under zero, so `applied` may be less
 * than asked for.
 */
export type AdminBatchResult = {
  resources: (AdminResource & {
    applied: number;
    /** The Pokémon came without its item, which the account already had */
    heldItemSkipped?: boolean;
  })[];
};

/** The last batch sent to an account; `targetId` is `null` once it is deleted */
export type AdminSentBatch = {
  targetId: number | null;
  targetName: string;
  operation: AdminOperation;
  resourceCount: number;
  /** ISO 8601 instant */
  createdAt: string;
};

/** Response of `GET /api/admin/batches`: the newest first */
export type AdminSentBatches = {
  batches: AdminSentBatch[];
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
  | 'RESET_ALL'
  | 'BATCH_GIVEN'
  | 'BATCH_REMOVED'
  | 'PRICE_CHANGED';

/** One change of the history; only the fields of its action are there */
export type AdminHistoryEntry = {
  id: number;
  /** ISO 8601 instant */
  createdAt: string;
  adminName: string;
  /** `null` for what is done to no account, like a price change */
  targetName: string | null;
  action: AdminAction;
  itemId?: string | null;
  currency?: AdminCurrency | null;
  quantity?: number | null;
  pokemonId?: number | null;
  shiny?: boolean | null;
  level?: number | null;
  heldItem?: string | null;
  enabled?: boolean | null;
  role?: Role | null;
  resources?: AdminResource[] | null;
} & Partial<PriceChangeDetails>;

/** What a `PRICE_CHANGED` entry adds, besides its `itemId` */
export type PriceChangeDetails = {
  kind: PriceKind;
  priceType: PriceType;
  /** `null` when it had none before */
  from: number | null;
  to: number;
};

/** Response of `GET /api/admin/history`: the newest first, and where the next page starts */
export type AdminHistoryPage = {
  entries: AdminHistoryEntry[];
  /** Pass it as `before` for the older ones; `null` when there are no more */
  nextBefore: string | number | null;
};

/** What is edited of a saved batch: its name, its icon and what it gives */
export type BatchSetDraft = {
  name: string;
  /** `game:<asset path>` or `sprites:<path in PokeAPI/sprites>` */
  icon: string;
  resources: AdminResource[];
  /** How often a TESTER may apply it; the API keeps its own when it is missing */
  limit?: SetLimit;
};

/** When the uses of a set come back */
export type LimitReset = 'DAILY' | 'HOURS' | 'DAYS' | 'WEEKS' | 'DATES';

export type SetLimit = {
  /** 1 to 99 */
  uses: number;
  reset: LimitReset;
  /** 1 to 99, only with HOURS, DAYS and WEEKS */
  every?: number | null;
  /** `YYYY-MM-DD` in UTC, both inclusive, only with DATES */
  from?: string | null;
  to?: string | null;
};

/** A saved batch of `/api/admin/sets` */
export type BatchSet = BatchSetDraft & {
  id: number;
  /** Where its icon is shown from */
  iconUrl: string;
  limit: SetLimit;
  /** A set between dates that are over, which no TESTER sees */
  expired: boolean;
};

/** A saved batch as a TESTER sees it, with their own uses */
export type TesterSet = Omit<BatchSet, 'expired'> & {
  usesLeft: number;
  /** ISO 8601 instants; `null` until the period starts */
  periodStartedAt: string | null;
  resetsAt: string | null;
  /** Only for a set between dates */
  expiresAt: string | null;
};

/** Response of `GET /api/tester/sets`; `now` is the clock of the server */
export type TesterSets = { now: string; sets: TesterSet[] };

/** Response of `POST /api/tester/sets/{id}/apply` */
export type TesterApplyResult = AdminBatchResult & { now: string; set: TesterSet };

/** Response of `GET /api/admin/sets` */
export type BatchSets = { sets: BatchSet[] };

/** What a new trainer is given: `/api/admin/starting-batch` */
export type StartingBatch = { resources: AdminResource[] };

/** Filters of the history, by part of a name */
export type AdminHistoryFilter = {
  admin: string;
  target: string;
};
