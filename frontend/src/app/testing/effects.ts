import { HttpTestingController } from '@angular/common/http/testing';
import { EffectOffer, ThrowChoice } from '../models/effect.model';
import { EFFECTS_URL, THROWS_URL } from '../services/effect.service';
import { EFFECTS } from '../Shop/effect-catalog';
import { SHINY_SHOP_URL } from '../services/shiny-shop.service';
import { settle } from './inventory';
import { shinyShopOf } from './shiny-shop';

/** What the server lists for an account that owns `owned` (the free level 0 ones need getting) */
export function offersOf(owned: readonly string[] = ['poke-ball']): EffectOffer[] {
  return EFFECTS.map(({ id, ball, level, price }) => ({
    id,
    ball: ball.name,
    level,
    price,
    owned: owned.includes(id),
  }));
}

/** Answers the requests for the effects of the account */
export async function flushEffects(
  http: HttpTestingController,
  owned: readonly string[] = ['poke-ball'],
  throws: ThrowChoice[] = [],
  upgrades: string[] = [],
  shinyTokens = 12,
): Promise<void> {
  await settle();
  // The Sparkle is got in the shiny token shop
  http
    .match(SHINY_SHOP_URL)
    .forEach((request) => request.flush(shinyShopOf({ owned: upgrades, shinyTokens })));
  http.match(EFFECTS_URL).forEach((request) => request.flush(offersOf(owned)));
  http.match(THROWS_URL).forEach((request) => request.flush(throws));
  await settle();
}
