import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { gsap } from 'gsap';
import { CONFETTI } from '../../shared/Feedback/effects-tokens';
import { screenOrigin } from '../../shared/Feedback/feedback.service';
import { CALM_MOTION, NO_MOTION } from '../../shared/reduced-motion';
import { SoundEffect } from '../../sound/sound-effects';
import { SoundService } from '../../sound/sound.service';
import { BURSTS, spread } from '../CircleCatch/capture-animator';
import { Rarity, RARITY_COLORS } from '../rarity';

type Celebration = { seconds: number; coins: number; particles: number; jingle: SoundEffect };

export const CELEBRATIONS: Record<Rarity, Celebration> = {
  common: { seconds: 1.6, coins: 5, particles: 1, jingle: 'caught' },
  uncommon: { seconds: 2, coins: 8, particles: 1.6, jingle: 'jPoco' },
  rare: { seconds: 2.5, coins: 12, particles: 1.6, jingle: 'jRaro' },
  legendary: { seconds: 3, coins: 16, particles: 2, jingle: 'jLeg' },
};

/** The elements a celebration moves */
export type VictoryStage = {
  /** The whole minigame, which jumps on the hit */
  scene: HTMLElement;
  /** Covers the scene, for flashes and darkness */
  overlay: HTMLElement;
  /** The Pokémon */
  mon: HTMLElement;
  /** The beams behind the Pokémon */
  rays: HTMLElement | null;
  /** The name of the Pokémon, stamped under it */
  stamp: HTMLElement;
  card: HTMLElement;
  /** Where the coins go; none fly without it */
  wallet: Element | null;
};

export type VictoryHooks = {
  /** The Pokémon stops being a silhouette */
  reveal: () => void;
  /** The coin [coin] of [coins] reached the wallet, counted from 0 */
  coin: (coin: number, coins: number) => void;
  /** The card is in sight, where a new record can be told */
  cardShown: () => void;
};

export type VictoryRun = {
  done: Promise<void>;
  /** Jumps to the end, without any more sounds */
  skip: () => void;
  stop: () => void;
};

/** Seconds between one coin and the next, and of its flight */
const COIN_GAP = 0.07;
const COIN_FLIGHT = 0.55;
/** A coin sounds a semitone higher than the one before, up to here */
const HIGHEST_TIN = 14;

/**
 * The celebration of a won minigame: freeze, beams, reveal, stamp, coins and card, longer and
 * louder the rarer the Pokémon. With calm motion nothing shakes, spins nor throws particles.
 */
@Injectable({ providedIn: 'root' })
export class VictoryAnimator {
  private readonly document = inject(DOCUMENT);
  private readonly sound = inject(SoundService);
  private readonly confetti = inject(CONFETTI);
  private readonly calmMotion = inject(CALM_MOTION);
  private readonly noMotion = inject(NO_MOTION);

  play(stage: VictoryStage, rarity: Rarity, hooks: VictoryHooks): VictoryRun {
    const { scene, overlay, mon, rays, stamp, card } = stage;
    const { seconds, coins, particles, jingle } = CELEBRATIONS[rarity];
    const calm = this.calmMotion();
    const color = RARITY_COLORS[rarity];
    const legendary = rarity === 'legendary';
    const rare = rarity === 'rare' || legendary;
    const flying = new Set<Element>();
    let silent = false;
    const play = (effect: SoundEffect, semitones = 0) => {
      if (!silent) {
        this.sound.play(effect, semitones);
      }
    };

    let finish: () => void = () => undefined;
    const done = new Promise<void>((resolve) => (finish = resolve));
    const clear = () => {
      flying.forEach((coin) => coin.remove());
      flying.clear();
    };
    const timeline = gsap.timeline({
      onComplete: () => {
        clear();
        finish();
      },
    });

    gsap.set(card, { opacity: 0, y: 40 });
    gsap.set(stamp, { opacity: 0, scale: 2.4, rotation: -14 });

    // The freeze of the hit
    if (!calm) {
      timeline.to(scene, { scale: 1.04, duration: 0.07, yoyo: true, repeat: 1, ease: 'none' });
    }
    timeline
      .set(overlay, { background: '#ffffff' })
      .to(overlay, { opacity: 0.75, duration: 0.05 }, '<')
      .to(overlay, { opacity: 0, duration: 0.18 });
    if (legendary) {
      timeline
        .set(overlay, {
          background: `radial-gradient(circle at 50% 40%, ${color}, #3d2a00)`,
        })
        .to(overlay, { opacity: 0.55, duration: 0.3 });
    }

    // The beams and the reveal
    const start = legendary ? 0.45 : 0.12;
    timeline.call(() => play(jingle), undefined, start);
    if (rays) {
      gsap.set(rays, { opacity: 0, scale: 0.4, rotation: 0, color });
      timeline.to(
        rays,
        {
          opacity: calm ? 0.5 : 0.95,
          scale: rare ? 1.35 : 1.1,
          duration: 0.35,
          ease: 'back.out(1.6)',
        },
        start,
      );
      if (!calm) {
        timeline.to(rays, { rotation: 120, duration: seconds, ease: 'none' }, start);
      }
      timeline.to(rays, { opacity: 0, duration: 0.4 }, seconds - 0.4);
    }
    timeline.call(hooks.reveal, undefined, start + 0.05);
    timeline.fromTo(
      mon,
      { scale: calm ? 1 : 0.6 },
      { scale: 1, duration: 0.45, ease: 'back.out(2.4)', immediateRender: false },
      start + 0.05,
    );
    if (!calm) {
      timeline.call(() => this.burst(mon, color, rarity, particles), undefined, start + 0.12);
    }
    if (rare) {
      const wave = (radius: number) =>
        `radial-gradient(circle at 50% 40%, transparent ${radius * 0.8}px, ${color} ${radius}px, #ffffff ${radius + 4}px, transparent ${radius * 1.2 + 8}px)`;
      timeline.set(overlay, { opacity: 0.9 }, start + 0.15);
      spread(timeline, overlay, wave, [10, scene.clientWidth || 400], 0.6, start + 0.15);
      timeline.to(overlay, { opacity: 0, duration: 0.25 }, start + 0.55);
    }

    // The stamp with the name and the rarity
    const stamped = start + 0.42;
    timeline.to(
      stamp,
      { opacity: 1, scale: 1, rotation: -6, duration: 0.22, ease: 'back.out(2.2)' },
      stamped,
    );
    timeline.call(() => play('stamp'), undefined, stamped + 0.12);
    if (!calm) {
      timeline
        .to(scene, { y: 3, duration: 0.04, repeat: 3, yoyo: true, ease: 'none' }, stamped + 0.14)
        .set(scene, { y: 0 }, stamped + 0.31);
    }

    // The coins, one by one into the wallet
    const coinsFrom = stamped + 0.32;
    for (let coin = 0; coin < coins; coin++) {
      const at = coinsFrom + coin * COIN_GAP;
      const flight = { progress: 0 };
      let element: HTMLElement | null = null;
      let path: ((progress: number) => { x: number; y: number }) | null = null;
      timeline.to(
        flight,
        {
          progress: 1,
          duration: calm ? 0.01 : COIN_FLIGHT,
          ease: 'power2.in',
          onStart: () => {
            if (!calm && !silent && stage.wallet) {
              path = this.path(mon, stage.wallet);
              element = this.coin();
              flying.add(element);
            }
          },
          onUpdate: () => {
            if (element && path) {
              const { progress } = flight;
              gsap.set(element, {
                ...path(progress),
                opacity: 1,
                scale: 0.4 + 0.8 * Math.sin(progress * Math.PI) + 0.3 * progress,
                rotation: progress * 540,
              });
            }
          },
          onComplete: () => {
            element?.remove();
            play('tin', Math.min(coin, HIGHEST_TIN));
            hooks.coin(coin, coins);
            if (!calm && !silent && stage.wallet) {
              gsap.fromTo(
                stage.wallet,
                { scale: 1 },
                { scale: 1.18, duration: 0.06, yoyo: true, repeat: 1 },
              );
            }
          },
        },
        at,
      );
    }

    // The card
    const carded = Math.min(coinsFrom + (coins - 1) * COIN_GAP + 0.5, seconds - 0.45);
    timeline.to(card, { opacity: 1, y: 0, duration: 0.3, ease: 'back.out(1.8)' }, carded);
    timeline.call(hooks.cardShown, undefined, carded + 0.3);
    if (legendary) {
      timeline.to(overlay, { opacity: 0, duration: 0.3 }, seconds - 0.35);
    }
    timeline.set({}, {}, seconds);

    const jump = () => {
      silent = true;
      timeline.progress(1);
      clear();
    };
    // Without motion the outcome is shown at once, with its fanfare
    if (this.noMotion()) {
      play(jingle);
      jump();
    }

    return {
      done,
      skip: () => {
        if (!silent) {
          jump();
        }
      },
      stop: () => {
        timeline.kill();
        clear();
      },
    };
  }

  private burst(mon: Element, color: string, rarity: Rarity, amount: number): void {
    const rare = rarity === 'rare' || rarity === 'legendary';
    const origin = screenOrigin(mon);
    for (const burst of BURSTS[rare ? 'stars' : 'fountain'](origin)) {
      this.confetti.fire({
        ...burst,
        particleCount: Math.round((burst.particleCount ?? 50) * amount),
        colors: [color, '#ffffff', '#ffd84a'],
        shapes: [rare ? 'star' : 'circle'],
        zIndex: 2000,
      });
    }
    if (rarity === 'legendary') {
      for (const burst of BURSTS.sides(origin)) {
        this.confetti.fire({ ...burst, colors: [color, '#ffffff'], zIndex: 2000 });
      }
    }
  }

  /** A curve from the Pokémon to the wallet that rises first */
  private path(from: Element, to: Element): (progress: number) => { x: number; y: number } {
    const center = (element: Element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2 };
    };
    const start = center(from);
    const end = center(to);
    const middle = {
      x: (start.x + end.x) / 2 + (Math.random() - 0.5) * 90,
      y: Math.min(start.y, end.y) - 60 - Math.random() * 50,
    };
    return (p) => {
      const u = 1 - p;
      return {
        x: u * u * start.x + 2 * u * p * middle.x + p * p * end.x - 11,
        y: u * u * start.y + 2 * u * p * middle.y + p * p * end.y - 11,
      };
    };
  }

  private coin(): HTMLElement {
    const coin = this.document.createElement('span');
    coin.className = 'dp-coin';
    coin.setAttribute('aria-hidden', 'true');
    coin.textContent = '₽';
    this.document.body.appendChild(coin);
    return coin;
  }
}
