import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ALL_GENERATIONS, isOf, regionKey } from '../catalog/generations';
import { TranslationKey } from '../i18n/translations';
import { PokemonCopy } from '../models/capture.model';
import { ImagePreloaderService } from '../services/image-preloader.service';
import { LanguageService } from '../services/language.service';
import { SessionStorageService } from '../services/session-storage.service';
import { ConfirmDialogComponent } from '../shared/ConfirmDialog/confirm-dialog';
import { SpeciesNames } from '../shared/Friends/Trades/trade-names';
import { GameFrameComponent } from '../shared/GameFrame/game-frame';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { NO_MOTION } from '../shared/reduced-motion';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { PageClock } from '../shared/Standby/page-clock';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../shared/TypeLabel/type-label';
import { SoundService } from '../sound/sound.service';
import { StarterStore } from '../store/starter.store';
import { shinySpriteUrl, spriteUrl } from '../transformer/pokemon.transformer';
import { StarterSpriteComponent } from './starter-sprite';

/** The types of the three of each region, in their order */
const TYPES = ['grass', 'fire', 'water'] as const;

/** The Poké Ball: when it shakes and when it opens, in milliseconds */
export const SHAKES = [700, 1400];
export const OPENS = 2300;

type Starter = { id: number; type: (typeof TYPES)[number] };

/** The stars around a shiny one, in hundredths of its place, and how big they are */
const STARS = [
  [22, 24, 34],
  [70, 18, 26],
  [78, 56, 38],
  [16, 62, 24],
  [34, 78, 18],
  [62, 80, 22],
] as const;

/**
 * The stage where an account chooses its starter, once: the three silhouettes of a region, the one
 * chosen a step forward under a spotlight, its Poké Ball opening and what came out of it. The choice
 * is saved before the ball opens, so leaving halfway loses nothing.
 */
@Component({
  selector: 'app-starter',
  templateUrl: './starter.component.html',
  styleUrl: './starter.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ConfirmDialogComponent,
    GameFrameComponent,
    NgTemplateOutlet,
    PgIconComponent,
    RouterLink,
    ScreenComponent,
    StarterSpriteComponent,
    TranslatePipe,
    TypeLabelComponent,
  ],
})
export class StarterComponent {
  private readonly store = inject(StarterStore);
  private readonly names = inject(SpeciesNames);
  private readonly language = inject(LanguageService);
  private readonly preloader = inject(ImagePreloaderService);
  private readonly sound = inject(SoundService);
  private readonly clock = inject(PageClock);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  private readonly still = inject(NO_MOTION);
  protected readonly phone = inject(PHONE_SCREEN)();
  protected readonly stars = STARS;

  /** The regions with their three starters, from the ones the server gives */
  protected readonly regions = computed(() =>
    ALL_GENERATIONS.map((generation) => ({
      key: regionKey(generation),
      starters: this.store
        .options()
        .filter((id) => isOf(generation, id))
        .map((id, index): Starter => ({ id, type: TYPES[index] })),
    })).filter(({ starters }) => starters.length),
  );
  protected readonly region = signal(0);
  protected readonly starters = computed(() => this.regions()[this.region()]?.starters ?? []);
  protected readonly selected = signal<Starter | null>(null);
  protected readonly confirming = signal(false);
  /** The sprites are here: until then the stage is all white */
  protected readonly ready = signal(false);

  /** `choosing` on the stage, `opening` with the Poké Ball and `done` with what came out */
  protected readonly phase = signal<'choosing' | 'opening' | 'done'>('choosing');
  /** The ball was seen opening, so what comes out does it with a flash */
  protected readonly burst = signal(false);
  protected readonly copy = signal<PokemonCopy | null>(null);

  protected readonly name = computed(() => this.nameOf(this.selected()));
  protected readonly regionName = computed(() => this.regions()[this.region()]?.key);

  private readonly waits: (() => void)[] = [];
  private destroyed = false;

  constructor() {
    afterNextRender(() => void this.show());
    const session = inject(SessionStorageService);
    effect(() => {
      // The session ended: there is nobody to give a starter to
      if (session.token() === null) {
        void this.router.navigateByUrl('/');
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.stop();
    });
  }

  protected nameOf(starter: Starter | null): string {
    return starter ? this.names.of(starter.id) : '';
  }

  protected typeKey({ type }: Starter): TranslationKey {
    return `types.${type}`;
  }

  /** Where each one is: the selected one at the front and the others at the sides */
  protected placeOf(starter: Starter): 'front' | 'left' | 'middle' | 'right' {
    const selected = this.selected();
    if (!selected) {
      return (['left', 'middle', 'right'] as const)[this.starters().indexOf(starter)];
    }
    if (starter === selected) {
      return 'front';
    }
    const others = this.starters().filter((other) => other !== selected);
    return others[0] === starter ? 'left' : 'right';
  }

  protected openRegion(index: number): void {
    if (index !== this.region()) {
      this.selected.set(null);
      this.region.set(index);
    }
  }

  protected select(starter: Starter): void {
    if (this.ready() && starter !== this.selected()) {
      this.selected.set(starter);
      this.sound.play('cry');
    }
  }

  protected async choose(): Promise<void> {
    const starter = this.selected();
    this.confirming.set(false);
    if (!starter || this.phase() !== 'choosing') {
      return;
    }
    this.phase.set('opening');
    const chosen = await this.store.choose(starter.id);
    if (this.destroyed) {
      return;
    }
    if (chosen === null) {
      this.phase.set('choosing');
      this.toasts.error(this.language.translate('starter.failed'));
      return;
    }
    if (chosen === 'already') {
      this.toasts.error(this.language.translate('starter.already'));
      void this.router.navigateByUrl('/');
      return;
    }
    this.copy.set(chosen.copy);
    if (this.still()) {
      this.finish();
      return;
    }
    const { pokemonId, shiny } = chosen.copy;
    await this.preloader.arrival(
      [shiny ? shinySpriteUrl(pokemonId) : spriteUrl(pokemonId)],
      this.clock,
    );
    // It may have been skipped meanwhile
    if (this.destroyed || this.phase() !== 'opening') {
      return;
    }
    for (const time of SHAKES) {
      this.waits.push(this.clock.after(time, () => this.sound.play('shake')));
    }
    this.waits.push(
      this.clock.after(OPENS, () => {
        this.burst.set(true);
        this.sound.play('ballOpen');
        this.finish();
      }),
    );
  }

  /** Ends the animation, or skips what is left of it */
  protected finish(): void {
    const copy = this.copy();
    if (!copy) {
      return;
    }
    this.stop();
    this.phase.set('done');
    this.sound.play(copy.shiny ? 'shiny' : 'jRaro');
  }

  private async show(): Promise<void> {
    await this.preloader.arrival(this.store.options().map(spriteUrl), this.clock);
    this.ready.set(true);
  }

  private stop(): void {
    this.waits.splice(0).forEach((cancel) => cancel());
  }
}
