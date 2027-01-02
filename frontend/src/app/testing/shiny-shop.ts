import { ShinyGroup, ShinyShop, ShinyUpgrade } from '../models/shiny-shop.model';

const UPGRADES: Record<ShinyGroup, string> = {
  wild: 'shiny-charm:10 dex-radar:7 old-whistle:10 shiny-chain:15 item-magnet:7 lure:10 legendary-trail:15 gentle-hit:12 return-ball:8',
  battle:
    'lasting-berries:10 exp-share-plus:10 protected-streak:5 golden-streak:10 eternal-berries:10 weekly-challenge:10',
  pokemon: 'personal-trainer:10 link-cable:10 camp:10 saved-teams:8 early-growth:8',
  daycare: 'incubator:5 daycare-slots:5 mystery-egg:15 twins:10',
  gathering:
    'special-fertilizer:5 auto-harvest:12 extra-hands:7 miner-lantern:5 ore-detector:5 miner-helmet:7 energy-drink:8 master-workshop:8',
  economy: 'regular-customer:12 fame:12 recycling:8',
  style: 'iridescent-style:10 sparkle-throw:8',
};

/** The shiny shop as the server would tell it once every upgrade is on sale */
export function shinyShopOf(
  changes: Partial<Omit<ShinyShop, 'upgrades'>> = {},
  unavailable: readonly string[] = [],
): ShinyShop {
  const upgrades = Object.entries(UPGRADES).flatMap(([group, list]) =>
    list.split(' ').map((entry): ShinyUpgrade => {
      const [id, price] = entry.split(':');
      return {
        id,
        group: group as ShinyGroup,
        price: Number(price),
        available: !unavailable.includes(id),
      };
    }),
  );
  return { upgrades, owned: [], shinyTokens: 12, ...changes };
}
