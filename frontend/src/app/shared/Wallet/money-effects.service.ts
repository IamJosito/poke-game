import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { CALM_MOTION } from '../reduced-motion';
import { SoundService } from '../../sound/sound.service';

type Point = { x: number; y: number };

/** Keeps the wallet from counting, so a celebration pays it coin by coin */
export type WalletHold = {
  /** The coin [coin] of [coins] arrived, counted from 0 */
  step(coin: number, coins: number): void;
  release(): void;
};

/** The most coins in the air for one payment, so a big one does not flood the screen */
const MAX_COINS = 10;
/** One more coin for each this many pokédollars, after the first three */
const POKEDOLLARS_PER_COIN = 300;
const FLIGHT_MS = 750;
/** Time between one coin and the next */
const STAGGER_MS = 60;

/** How many coins show an amount: a few for little, more for more, never too many */
export function coinsFor(pokedollars: number): number {
  if (pokedollars <= 0) {
    return 0;
  }
  return Math.min(MAX_COINS, 3 + Math.floor(pokedollars / POKEDOLLARS_PER_COIN));
}

function centerOf(element: Element): Point {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

/**
 * The money effects of the app: coins that fly into the wallet of the title bar when something
 * pays, and out of it towards what is bought, which shines. The sounds follow the mute button, and
 * with calm or no motion nothing flies.
 */
@Injectable({ providedIn: 'root' })
export class MoneyEffectsService {
  private readonly document = inject(DOCUMENT);
  private readonly sound = inject(SoundService);
  private readonly calmMotion = inject(CALM_MOTION);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  /** Where the coins go and come from: the wallet on screen */
  private wallet: Element | null = null;

  private readonly share = signal<number | null>(null);
  /** While held, the part of what was paid that the wallet shows; otherwise `null` */
  readonly held = this.share.asReadonly();
  private holds = 0;

  hold(): WalletHold {
    const own = ++this.holds;
    this.share.set(0);
    // A hold taken over by a newer one does nothing
    const current = () => own === this.holds;
    return {
      step: (coin, coins) => {
        if (current() && this.share() !== null) {
          this.share.set((coin + 1) / coins);
        }
      },
      release: () => {
        if (current()) {
          this.share.set(null);
        }
      },
    };
  }

  /** The wallet element on screen, where the coins of a celebration go */
  target(): Element | null {
    return this.wallet;
  }

  /** The wallet on screen; each page has its own title bar, so it changes with the page */
  attach(wallet: Element): void {
    this.wallet = wallet;
  }

  detach(wallet: Element): void {
    if (this.wallet === wallet) {
      this.wallet = null;
    }
  }

  /** Something paid: coins fly into the wallet, from [from] or from the middle of the screen */
  earn(pokedollars: number, shinyTokens = 0, from?: Element): void {
    if (pokedollars <= 0 && shinyTokens <= 0) {
      return;
    }
    this.sound.play('coins');
    if (!this.canMove() || !this.wallet) {
      return;
    }
    const start = from ? centerOf(from) : this.middle();
    const end = centerOf(this.wallet);
    this.fly(start, end, coinsFor(pokedollars), 'money-coin');
    this.fly(start, end, Math.min(shinyTokens, MAX_COINS), 'money-coin money-coin--shiny');
  }

  /** Something was bought: [item] shines and coins leave the wallet towards it */
  spend(item: Element, pokedollars: number): void {
    this.sound.play('purchase');
    if (!this.canMove()) {
      return;
    }
    item.animate?.(
      [
        { filter: 'brightness(1)', transform: 'scale(1)' },
        { filter: 'brightness(1.6) drop-shadow(0 0 10px #ffd84a)', transform: 'scale(1.06)' },
        { filter: 'brightness(1)', transform: 'scale(1)' },
      ],
      { duration: 500, easing: 'ease-out' },
    );
    if (this.wallet) {
      this.fly(centerOf(this.wallet), centerOf(item), coinsFor(pokedollars), 'money-coin');
    }
  }

  private canMove(): boolean {
    return this.isBrowser && !this.calmMotion();
  }

  private middle(): Point {
    const view = this.document.defaultView;
    return { x: (view?.innerWidth ?? 0) / 2, y: (view?.innerHeight ?? 0) / 2 };
  }

  /** Each coin jumps up a little and then curves to the end, one after another */
  private fly(start: Point, end: Point, count: number, className: string): void {
    for (let index = 0; index < count; index++) {
      const coin = this.document.createElement('span');
      coin.className = className;
      coin.setAttribute('aria-hidden', 'true');
      // Spread out a little, so they do not all leave from the same pixel
      const spread = ((index % 5) - 2) * 10;
      coin.style.left = `${start.x + spread}px`;
      coin.style.top = `${start.y}px`;
      this.document.body.appendChild(coin);

      const dx = end.x - start.x - spread;
      const dy = end.y - start.y;
      const flight = coin.animate?.(
        [
          { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 0 },
          {
            transform: `translate(calc(-50% + ${dx * 0.2}px), calc(-50% + ${dy * 0.2 - 40}px)) scale(1)`,
            opacity: 1,
            offset: 0.3,
          },
          {
            transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.5)`,
            opacity: 0.4,
          },
        ],
        {
          duration: FLIGHT_MS,
          delay: index * STAGGER_MS,
          easing: 'cubic-bezier(0.45, 0, 0.6, 1)',
          fill: 'backwards',
        },
      );
      if (flight) {
        flight.onfinish = () => coin.remove();
        flight.oncancel = () => coin.remove();
      } else {
        coin.remove();
      }
    }
  }
}
