import { TranslationKey } from '../../i18n/translations';
import { PgIconName } from '../PgIcon/pg-icon';

/** A page the menu leads to */
export type NavItem = {
  path: string;
  /** What the side menu says */
  label: TranslationKey;
  /** What the shortcuts under the title bar of a phone say */
  short: TranslationKey;
  icon: PgIconName;
  /** The addresses that count as this page, when more than its own */
  also?: readonly string[];
};

export type NavGroupId = 'adventure' | 'pokemon' | 'resources' | 'system';

export type NavGroup = { id: NavGroupId; label: TranslationKey; items: readonly NavItem[] };

export const HOME_ITEM: NavItem = {
  path: '/',
  label: 'nav.home',
  short: 'nav.home',
  icon: 'home',
};

export const ADVENTURE_ITEMS: readonly NavItem[] = [
  { path: '/minigames', label: 'nav.story', short: 'nav.storyShort', icon: 'story' },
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

export const SETTINGS_ITEM: NavItem = {
  path: '/settings',
  label: 'menu.settings',
  short: 'menu.settings',
  icon: 'settings',
};

export const ADMIN_ITEM: NavItem = {
  path: '/admin',
  label: 'nav.admin',
  short: 'nav.admin',
  icon: 'admin',
};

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

/** The tab of the bottom bar an address belongs to; the minigames and battles are adventure */
export type TabId = 'home' | 'adventure' | 'pokemon' | 'resources' | 'more';

export function tabOf(url: string): TabId | null {
  if (isInside(url, '/')) {
    return 'home';
  }
  const inside = (items: readonly NavItem[]) => items.some(({ path }) => isInside(url, path));
  if (inside(ADVENTURE_ITEMS) || ['/battle', '/battles'].some((path) => isInside(url, path))) {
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
