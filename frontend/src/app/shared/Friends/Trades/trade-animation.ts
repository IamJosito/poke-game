import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { battleSprite } from '../../../Battle/battle-view';
import { ImagePreloaderService } from '../../../services/image-preloader.service';
import { SoundService } from '../../../sound/sound.service';
import { GameFrameComponent } from '../../GameFrame/game-frame';
import { PHONE_SCREEN } from '../../phone-screen';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { PokeBallComponent } from '../../PokeBall/poke-ball';
import { NO_MOTION } from '../../reduced-motion';
import { PageClock } from '../../Standby/page-clock';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { SpeciesNames } from './trade-names';

type Traded = { pokemonId: number; shiny: boolean };

/** What the animation of a trade tells */
export type TradeScene = {
  friend: string;
  sent: Traded;
  /** As it left the friend */
  received: Traded;
  /** What it evolved into on arriving, if it did */
  evolvedTo: number | null;
};

/** How long the images may take before the animation starts without them */
const IMAGES_MS = 1500;

/** When each thing happens, in milliseconds. The styles have the moves, on the same 11 seconds */
const AT = {
  shrinks: 1100,
  sendingGone: 5060,
  received: 5280,
  whitens: 7040,
  receivedGone: 7920,
  flash: 8030,
  evolved: 8360,
  stamp: 8800,
};

/**
 * The trade over the page: the Pokémon goes into its Poké Ball, the two balls cross, the one of the
 * friend comes out and, if it evolves when traded, it does. It stays at the end until «Back».
 */
@Component({
  selector: 'app-trade-animation',
  templateUrl: './trade-animation.html',
  styleUrl: './trade-animation.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GameFrameComponent, PgIconComponent, PokeBallComponent, TranslatePipe],
})
export class TradeAnimationComponent {
  private readonly sound = inject(SoundService);
  private readonly preloader = inject(ImagePreloaderService);
  private readonly still = inject(NO_MOTION);
  protected readonly names = inject(SpeciesNames);
  protected readonly phone = inject(PHONE_SCREEN)();

  readonly scene = input.required<TradeScene>();
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly started = signal(false);
  protected readonly message = signal<'sending' | 'received' | 'evolved' | null>(null);
  protected readonly last = computed(
    () => this.scene().evolvedTo ?? this.scene().received.pokemonId,
  );

  private readonly clock = inject(PageClock);
  private readonly timers: (() => void)[] = [];
  private releaseMusic: () => void = () => undefined;
  private destroyed = false;

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal?.();
      void this.start();
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.timers.forEach((cancel) => cancel());
      this.releaseMusic();
    });
  }

  protected sprite({ shiny }: Traded, pokemonId: number): string {
    return battleSprite(pokemonId, { shiny });
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }

  private async start(): Promise<void> {
    const { sent, received, evolvedTo } = this.scene();
    const urls = [
      this.sprite(sent, sent.pokemonId),
      this.sprite(received, received.pokemonId),
      ...(evolvedTo ? [this.sprite(received, evolvedTo)] : []),
    ];
    await Promise.race([
      this.preloader.preload(urls, { concurrency: urls.length }),
      new Promise<void>((resolve) => this.timers.push(this.clock.after(IMAGES_MS, resolve))),
    ]);
    if (this.destroyed) {
      return;
    }
    this.started.set(true);
    if (this.still()) {
      this.message.set(evolvedTo ? 'evolved' : 'received');
      if (evolvedTo) {
        this.fanfare();
      }
      return;
    }
    this.message.set('sending');
    this.at(AT.shrinks, () => this.sound.play('trade'));
    this.at(AT.sendingGone, () => this.message.set(null));
    this.at(AT.received, () => this.message.set('received'));
    if (evolvedTo) {
      // The same sounds as an evolution after a battle
      this.at(AT.whitens, () => {
        this.releaseMusic = this.sound.holdMusic('evolution');
        this.sound.play('evo');
      });
      this.at(AT.receivedGone, () => this.message.set(null));
      this.at(AT.flash, () => {
        this.releaseMusic();
        this.fanfare();
      });
      this.at(AT.evolved, () => this.message.set('evolved'));
      this.at(AT.stamp, () => this.sound.play('stamp'));
    }
  }

  private fanfare(): void {
    this.sound.play('jLeg');
    this.sound.play('cry', -3);
  }

  private at(time: number, then: () => void): void {
    this.timers.push(this.clock.after(time, then));
  }
}
