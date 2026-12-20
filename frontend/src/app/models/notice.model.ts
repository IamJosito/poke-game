import { AdminCurrency, AdminResource } from './admin.model';

/** What an admin did to the account: gave something, or reset all its progress */
export type NoticeKind = 'GIFT' | 'RESET';

/**
 * A notice not read yet. A GIFT brings `itemId` (a ball or a berry), `currency`, or `pokemonId`
 * and `shiny`, with `quantity` when it applies; or a whole batch in `resources`.
 */
export type Notice = {
  id: number;
  createdAt: string;
  kind: NoticeKind;
  itemId?: string | null;
  currency?: AdminCurrency | null;
  quantity?: number | null;
  pokemonId?: number | null;
  shiny?: boolean | null;
  level?: number | null;
  resources?: AdminResource[] | null;
};

/** Answer of `GET /api/notices`: the unread ones, the oldest first */
export type NoticeList = { notices: Notice[] };

/** The notices of one modal: a reset, or every gift together */
export type NoticeView = { kind: NoticeKind; notices: Notice[] };
