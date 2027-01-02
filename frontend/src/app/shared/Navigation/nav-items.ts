import { TranslationKey } from '../../i18n/translations';
import { PgIconName } from '../PgIcon/pg-icon';

/** A page the menu leads to */
export type NavItem = {
  /** Null for one that is not ready yet: it is shown off, as «Coming soon» */
  path: string | null;
  /** What the side menu says */
  label: TranslationKey;
  /** What the shortcuts under the title bar of a phone say */
  short: TranslationKey;
  icon: PgIconName;
};

export type NavGroupId = 'adventure' | 'pokemon' | 'resources' | 'system';

export type NavGroup = { id: NavGroupId; label: TranslationKey; items: readonly NavItem[] };

export const HOME_ITEM = {
  path: '/',
  label: 'nav.home',
  short: 'nav.home',
  icon: 'home',
} satisfies NavItem;

export const LEADERS_ITEM = {
  path: '/leaders',
  label: 'nav.leaders',
  short: 'nav.leadersShort',
  icon: 'medal',
} satisfies NavItem;

export const BATTLES_ITEM = {
  path: '/battles',
  label: 'nav.battles',
  short: 'nav.battlesShort',
  icon: 'battles',
} satisfies NavItem;

export const ADVENTURE_ITEMS: readonly NavItem[] = [
  LEADERS_ITEM,
  BATTLES_ITEM,
  { path: '/arcade', label: 'nav.arcade', short: 'nav.arcadeShort', icon: 'arcade' },
  { path: '/idle', label: 'nav.gathering', short: 'nav.gathering', icon: 'gathering' },
  { path: '/training', label: 'nav.training', short: 'nav.training', icon: 'training' },
];

export const POKEMON_ITEMS: readonly NavItem[] = [
  { path: '/pokedex', label: 'common.pokedex', short: 'common.pokedex', icon: 'pokedex' },
  { path: '/box', label: 'box.heading', short: 'nav.boxShort', icon: 'box' },
  { path: '/card', label: 'menu.trainerCard', short: 'nav.cardShort', icon: 'card' },
];

export const RESOURCES_ITEMS: readonly NavItem[] = [
  { path: '/shop', label: 'nav.shop', short: 'nav.shop', icon: 'shop' },
  { path: '/workshop', label: 'nav.workshop', short: 'nav.workshop', icon: 'workshop' },
  { path: '/bag', label: 'nav.bag', short: 'nav.bag', icon: 'bag' },
];

export const SETTINGS_ITEM = {
  path: '/settings',
  label: 'menu.settings',
  short: 'menu.settings',
  icon: 'settings',
} satisfies NavItem;

export const ADMIN_ITEM = {
  path: '/admin',
  label: 'nav.admin',
  short: 'nav.admin',
  icon: 'admin',
} satisfies NavItem;

/** The groups of the side menu, in order; the system one is completed with the admin panel */
export const NAV_GROUPS: readonly NavGroup[] = [
  { id: 'adventure', label: 'nav.groupAdventure', items: ADVENTURE_ITEMS },
  { id: 'pokemon', label: 'nav.groupPokemon', items: POKEMON_ITEMS },
  { id: 'resources', label: 'nav.groupResources', items: RESOURCES_ITEMS },
  { id: 'system', label: 'nav.groupSystem', items: [SETTINGS_ITEM] },
];

/** Whether an address is the page of an item: the page itself or one inside it */
export function isInside(url: string, path: string): boolean {
  const clean = url.split(/[?#]/)[0];
  if (path === '/') {
    return clean === '/';
  }
  return clean === path || clean.startsWith(`${path}/`);
}

/** Whether an item is the one marked at an address: a battle and the minigames have no item */
export function isCurrent(url: string, { path }: NavItem): boolean {
  return path !== null && isInside(menuPageOf(url), path);
}

/** The page of the menu a battle, a capture without an account or the starter belongs to, or the same address */
function menuPageOf(url: string): string {
  if (isInside(url, '/battle')) {
    const mode = /[?&]mode=([^&#]*)/.exec(url)?.[1];
    return mode === 'arcade'
      ? '/arcade'
      : mode === 'gym' || mode === 'league' || mode === 'weekly'
        ? LEADERS_ITEM.path
        : '/battles';
  }
  if (isInside(url, '/minigames')) {
    return '/battles';
  }
  // The starter is what an account finds instead of the main menu
  return isInside(url, '/starter') ? '/' : url;
}

/** The tab of the bottom bar an address belongs to */
export type TabId = 'home' | 'adventure' | 'pokemon' | 'resources' | 'more';

export function tabOf(url: string): TabId | null {
  if (isCurrent(url, HOME_ITEM)) {
    return 'home';
  }
  const inside = (items: readonly NavItem[]) => items.some((item) => isCurrent(url, item));
  if (inside(ADVENTURE_ITEMS)) {
    return 'adventure';
  }
  if (inside(POKEMON_ITEMS)) {
    return 'pokemon';
  }
  if (inside(RESOURCES_ITEMS)) {
    return 'resources';
  }
  if (
    ['/settings', '/admin', '/reputation', '/friends/teams'].some((path) => isInside(url, path))
  ) {
    return 'more';
  }
  return null;
}
