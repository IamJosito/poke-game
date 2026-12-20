import { DecimalPipe } from '@angular/common';
import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { gsap } from 'gsap';
import { FeedbackService } from '../../shared/Feedback/feedback.service';
import { CALM_MOTION, NO_MOTION } from '../../shared/reduced-motion';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { MONEY_BONUS_PERCENT } from '../../shared/Wallet/berries';
import { MoneyEffectsService } from '../../shared/Wallet/money-effects.service';
import { REWARDS } from '../../shared/Wallet/rewards';
import { SoundService } from '../../sound/sound.service';
import { ArcadeStore } from '../../store/arcade.store';
import { CaptureStore } from '../../store/capture.store';
import { Rarity, RARITY_COLORS, rarityKey } from '../rarity';
import { WildEncounter } from '../wild-encounter';
import { VictoryAnimator, VictoryRun } from './victory-animator';

/** How long the bar to the next Pokémon takes */
export const NEXT_MS = 1300;
export const CALM_NEXT_MS = 600;
export const FLED_NEXT_MS = 1800;
/** When the one that got away leaves, and when the arcade tells its game is over */
export const ARCADE_LEAVE_MS = 1000;
export const ARCADE_OVER_MS = 1900;
export const STORY_LEAVE_MS = 1100;
/** How long the Pokémon takes to leave before the next one is brought */
const EXIT_MS = 250;

/**
 * The end of a round, over the minigame: the celebration and the card of a catch, or the escape of
 * the Pokémon. Then the next one comes by itself. A tap skips what is going on.
 */
@Component({
  selector: 'app-round-end',
  templateUrl: './round-end.html',
  // Global, as the beams and the coins are outside of it, but loaded with the minigames
  styleUrls: ['./round-end.scss', '../minigame-fx.scss'],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, DecimalPipe],
  host: { class: 'absolute inset-0 z-30 block cursor-pointer', '(click)': 'skip()' },
})
export class RoundEndComponent {
  /** The whole minigame */
  readonly scene = input.required<HTMLElement>();
  /** The Pokémon */
  readonly mon = input.required<HTMLElement | null>();
  readonly rays = input<HTMLElement | null>(null);
  readonly name = input.required<string>();
  readonly rarity = input.required<Rarity>();
  readonly shiny = input(false);

  protected readonly encounter = inject(WildEncounter);
  protected readonly arcade = inject(ArcadeStore);
  private readonly captureStore = inject(CaptureStore);
  private readonly animator = inject(VictoryAnimator);
  private readonly feedback = inject(FeedbackService);
  private readonly money = inject(MoneyEffectsService);
  private readonly sound = inject(SoundService);
  private readonly calmMotion = inject(CALM_MOTION);
  private readonly noMotion = inject(NO_MOTION);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly overlay = viewChild.required<ElementRef<HTMLElement>>('overlay');
  private readonly stampRow = viewChild<ElementRef<HTMLElement>>('stampRow');
  private readonly stamp = viewChild<ElementRef<HTMLElement>>('stamp');
  private readonly card = viewChild<ElementRef<HTMLElement>>('card');
  private readonly record = viewChild<ElementRef<HTMLElement>>('record');
  private readonly streak = viewChild<ElementRef<HTMLElement>>('streak');

  protected readonly won = this.encounter.closing() === 'won';
  protected readonly arcadeMode = this.encounter.mode === 'arcade';
  protected readonly cap = REWARDS.arcadeMax;
  protected readonly berryPercent = MONEY_BONUS_PERCENT;
  protected readonly color = computed(() => RARITY_COLORS[this.rarity()]);
  protected readonly rarityKey = computed(() => rarityKey(this.rarity()));
  /** What the capture itself paid, without what comes on top */
  protected readonly base = computed(() => {
    const earned = this.encounter.result()?.earned;
    return earned
      ? earned.pokedollars -
          earned.firstCaptureBonus -
          (earned.berryBonus ?? 0) -
          (earned.effectBonus ?? 0)
      : 0;
  });

  /** The celebration, or the leaving of the one that got away, is over */
  protected readonly played = signal(false);
  private readonly cardShown = signal(false);
  private recordTold = false;
  /** Milliseconds of the bar to the next Pokémon, once it runs */
  protected readonly waiting = signal<number | null>(null);
  private run: VictoryRun | null = null;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private destroyed = false;
  /** The next Pokémon was asked for, so it comes in once this one is gone */
  private leaving = false;

  constructor() {
    afterNextRender(() => (this.won ? this.celebrate() : this.escape()));

    // The wallet gets all of it once the coins are in and the server has answered
    effect(() => {
      if (this.won && this.played() && this.encounter.result()) {
        untracked(() => this.encounter.payAll());
      }
    });
    // The bar waits for the answer, and for the warning of the full Boxes to be read
    effect(() => {
      const ready =
        this.played() &&
        (this.won ? !!this.encounter.result() && !this.captureStore.fullBoxes() : !this.arcadeMode);
      if (ready) {
        untracked(() => this.wait());
      }
    });
    // The scene can be taller than the window, so the card is brought into view
    afterRenderEffect(() => {
      const card = this.card()?.nativeElement;
      // It grows when the answer arrives
      this.encounter.result();
      if (card && (this.cardShown() || !this.won)) {
        const behavior = this.calmMotion() ? 'auto' : 'smooth';
        card.scrollIntoView?.({ block: 'nearest', behavior });
      }
    });
    // The streak of the arcade beats once, as it just grew
    afterRenderEffect(() => {
      const streak = this.streak()?.nativeElement;
      if (streak && this.cardShown()) {
        untracked(() => this.feedback.pop(streak, 1.45));
      }
    });
    // A new record, whenever both the card and the answer are there
    afterRenderEffect(() => {
      const badge = this.record()?.nativeElement;
      if (badge && this.cardShown() && !this.recordTold) {
        this.recordTold = true;
        untracked(() => {
          this.sound.play('record');
          this.feedback.pop(badge);
          this.feedback.sparks(badge, ['#ffd84a', '#ffffff', '#f2b942'], 26, 'star');
        });
      }
    });

    inject(DestroyRef).onDestroy(() => this.leave());
  }

  /** A tap on the scene: to the end of what is going on, or straight to the next Pokémon */
  protected skip(): void {
    if (!this.played()) {
      if (this.won) {
        this.run?.skip();
      } else {
        this.gone();
      }
    } else if (this.waiting() !== null) {
      this.next();
    }
  }

  private celebrate(): void {
    const mon = this.mon();
    const stampRow = this.stampRow()?.nativeElement;
    const stamp = this.stamp()?.nativeElement;
    const card = this.card()?.nativeElement;
    if (!mon || !stampRow || !stamp || !card) {
      return;
    }
    // Under the Pokémon, wherever this minigame draws it
    const top =
      mon.getBoundingClientRect().bottom - this.element.nativeElement.getBoundingClientRect().top;
    stampRow.style.top = `${Math.max(0, top - 8)}px`;
    this.run = this.animator.play(
      {
        scene: this.scene(),
        overlay: this.overlay().nativeElement,
        mon,
        rays: this.rays(),
        stamp,
        card,
        wallet: this.money.target(),
      },
      this.rarity(),
      {
        reveal: this.encounter.reveal,
        coin: this.encounter.payCoin,
        cardShown: () => this.cardShown.set(true),
      },
    );
    void this.run.done.then(() => {
      if (!this.destroyed) {
        this.cardShown.set(true);
        this.played.set(true);
        this.encounter.settle();
      }
    });
  }

  private escape(): void {
    const mon = this.mon();
    if (mon && !this.calmMotion()) {
      gsap.fromTo(mon, { scale: 0.8 }, { scale: 1, duration: 0.3 });
    }
    this.later(this.arcadeMode ? ARCADE_LEAVE_MS : STORY_LEAVE_MS, () => this.flee());
    this.later(this.arcadeMode ? ARCADE_OVER_MS : STORY_LEAVE_MS + 600, () => this.gone());
  }

  private flee(): void {
    this.sound.play('fled');
    const mon = this.mon();
    if (mon && !this.noMotion()) {
      gsap.to(mon, {
        x: this.calmMotion() ? 0 : 260,
        opacity: 0,
        duration: 0.6,
        ease: 'power2.in',
      });
    }
  }

  /** The one that got away has left */
  private gone(): void {
    this.clearTimers();
    const mon = this.mon();
    if (mon) {
      gsap.set(mon, { opacity: 0 });
    }
    if (this.arcadeMode) {
      this.sound.play('pop');
    }
    this.played.set(true);
    this.encounter.settle();
  }

  private wait(): void {
    if (this.waiting() !== null) {
      return;
    }
    const calm = this.calmMotion();
    const ms = this.won ? (calm ? CALM_NEXT_MS : NEXT_MS) : FLED_NEXT_MS;
    this.waiting.set(ms);
    this.later(ms, () => this.next());
  }

  private next(): void {
    if (this.leaving) {
      return;
    }
    this.leaving = true;
    this.clearTimers();
    const mon = this.mon();
    if (!this.won || !mon || this.noMotion()) {
      this.encounter.advance();
      return;
    }
    this.sound.play('whoosh');
    gsap.to(mon, { x: this.calmMotion() ? 0 : -60, opacity: 0, duration: EXIT_MS / 1000 });
    this.later(EXIT_MS, () => this.encounter.advance());
  }

  /** Leaves the elements of the minigame as they were, and brings the next Pokémon in */
  private leave(): void {
    this.destroyed = true;
    this.clearTimers();
    this.run?.stop();
    const mon = this.mon();
    const moved = [this.scene(), mon, this.rays()].filter((element) => !!element);
    gsap.killTweensOf(moved);
    gsap.set(moved, { clearProps: 'transform,translate,rotate,scale,opacity' });
    if (this.leaving && mon && !this.calmMotion()) {
      gsap.fromTo(
        mon,
        { scale: 0, y: 30 },
        { scale: 1, y: 0, duration: 0.45, ease: 'back.out(2.2)' },
      );
    }
  }

  private later(milliseconds: number, run: () => void): void {
    this.timers.push(setTimeout(run, milliseconds));
  }

  private clearTimers(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }
}
