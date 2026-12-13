import { faClock } from '@fortawesome/free-solid-svg-icons/faClock';
import { IconComponent } from '../../shared/Icon/icon';
import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { CollectedItem } from '../../models/farm.model';
import { LanguageService } from '../../services/language.service';
import { RarityPillComponent } from '../../shared/RarityPill/rarity-pill';
import { CALM_MOTION } from '../../shared/reduced-motion';
import { ScreenComponent } from '../../shared/Screen/screen.component';
import { ToastService } from '../../shared/Toast/toast.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { WorkBadgeComponent } from '../../shared/WorkBadge/work-badge';
import { SoundService } from '../../sound/sound.service';
import { AuthStore } from '../../store/auth.store';
import { FarmStore } from '../../store/farm.store';
import { PokemonStore } from '../../store/pokemon.store';
import { shinySpriteUrl, spriteUrl } from '../../transformer/pokemon.transformer';
import { AddWorkersComponent } from './AddWorkers/add-workers';
import { BonguriSpriteComponent } from './BonguriTree/bonguri-sprite';
import { BonguriTreeComponent } from './BonguriTree/bonguri-tree';
import { CollectedDialogComponent } from './CollectedDialog/collected-dialog';
import { BASE_MINUTES, countdown, MINUTES_SAVED, roundMinutes } from './farm-rules';

/** An apricorn on its way from its tree to the bag, in pixels of the window */
type Flight = {
  id: number;
  slot: number;
  itemId: string;
  x: number;
  y: number;
  size: number;
  dx: number;
  dy: number;
  delay: number;
};

/** How long an apricorn takes from its tree to the bag, as the animation of the styles does */
export const FLIGHT_MS = 1750;
/** Between one tree and the next when all are collected */
export const STAGGER_MS = 300;
/** The bag stays a moment after the last one */
export const BAG_LINGER_MS = 500;

/** How long a tree squashes before its apricorn jumps out */
export const SPIT_MS = 300;
/** The whistle that leads the sound of the bag, before the apricorn lands */
export const WHISTLE_MS = 150;

/** The apricorn farm: seven trees to collect and the Pokémon that make them grow sooner */
@Component({
  selector: 'app-farm',
  templateUrl: './farm.component.html',
  styleUrl: './farm.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IconComponent,
    TranslatePipe,
    NgOptimizedImage,
    ScreenComponent,
    RarityPillComponent,
    WorkBadgeComponent,
    BonguriTreeComponent,
    BonguriSpriteComponent,
    AddWorkersComponent,
    CollectedDialogComponent,
  ],
  host: { '(document:visibilitychange)': 'onVisibilityChange()' },
})
export class FarmComponent {
  protected readonly icons = { time: faClock };
  protected readonly farm = inject(FarmStore);
  protected readonly authStore = inject(AuthStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly toasts = inject(ToastService);
  private readonly language = inject(LanguageService);
  private readonly calmMotion = inject(CALM_MOTION);
  private readonly sound = inject(SoundService);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly bag = viewChild<ElementRef<HTMLElement>>('bag');

  protected readonly countdown = countdown;
  protected readonly baseMinutes = BASE_MINUTES;

  /** While the server answers */
  protected readonly busy = signal(false);
  protected readonly adding = signal(false);
  /** What collecting all gave, shown in a dialog */
  protected readonly collected = signal<readonly CollectedItem[] | null>(null);
  protected readonly flights = signal<readonly Flight[]>([]);
  /** Apricorns that reached the bag, which bounces with each */
  protected readonly arrivals = signal(0);
  private nextFlight = 0;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  protected readonly minutes = computed(() => roundMinutes(this.farm.secondsPerTree() / 60));
  protected readonly savedMinutes = computed(() => roundMinutes(BASE_MINUTES - this.minutes()));

  protected readonly workers = computed(() => {
    const names = new Map(
      this.pokemonStore.pokemons().map((pokemon) => [pokemon.id, pokemon.displayName]),
    );
    return this.farm.workers().map((worker) => ({
      ...worker,
      name: names.get(worker.pokemonId) ?? `#${worker.pokemonId}`,
      image: worker.shiny ? shinySpriteUrl(worker.pokemonId) : spriteUrl(worker.pokemonId),
      minutes: MINUTES_SAVED[worker.rarity],
    }));
  });
  protected readonly workingIds = computed(() => this.farm.workers().map(({ copyId }) => copyId));
  protected readonly freeSlots = computed(() =>
    Array.from({ length: this.farm.freeSlots() }, (_, index) => index),
  );

  constructor() {
    this.farm.show();
    inject(DestroyRef).onDestroy(() => this.timers.forEach((timer) => clearTimeout(timer)));
  }

  /** The farm kept growing while the tab was away */
  protected onVisibilityChange(): void {
    if (this.document.visibilityState === 'visible') {
      void this.farm.load();
    }
  }

  protected colorKey(itemId: string): TranslationKey {
    return `farmColors.${itemId}` as TranslationKey;
  }

  /** The apricorn leaving that tree, if one is */
  protected leaving(slot: number): Flight | undefined {
    return this.flights().find((flight) => flight.slot === slot);
  }

  protected async collect(slot: number): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    const outcome = await this.farm.collect(slot);
    this.busy.set(false);
    const [item] = outcome.status === 'collected' ? outcome.collected : [];
    if (!item) {
      this.fail('farm.collectFailed');
      return;
    }
    this.harvest([item], () =>
      this.toasts.success(
        this.language.translate('farm.collectedOne', {
          color: this.language.translate(this.colorKey(item.itemId)),
          count: item.quantity,
        }),
      ),
    );
  }

  protected async collectAll(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    const outcome = await this.farm.collectAll();
    this.busy.set(false);
    const collected = outcome.status === 'collected' ? outcome.collected : [];
    if (!collected.length) {
      this.fail('farm.collectFailed');
      return;
    }
    this.harvest(collected, () => this.collected.set(collected));
  }

  protected async add(copyIds: number[]): Promise<void> {
    this.adding.set(false);
    this.busy.set(true);
    if ((await this.farm.addWorkers(copyIds)) !== 'done') {
      this.fail('farm.addFailed');
    }
    this.busy.set(false);
  }

  protected async removeWorker(copyId: number): Promise<void> {
    this.busy.set(true);
    if ((await this.farm.removeWorker(copyId)) !== 'done') {
      this.fail('farm.removeFailed');
    }
    this.busy.set(false);
  }

  protected retry(): void {
    void this.farm.load();
  }

  private fail(key: TranslationKey): void {
    this.toasts.error(this.language.translate(key));
  }

  /** Sends each apricorn to the bag, one after another, and then [done]; at once without motion */
  private harvest(items: readonly CollectedItem[], done: () => void): void {
    if (this.calmMotion()) {
      this.sound.play('bagDrop');
      done();
      return;
    }
    const flights = items.map((item, index) => this.flightOf(item.itemId, index * STAGGER_MS));
    this.flights.update((current) => [...current, ...flights]);
    for (const flight of flights) {
      this.after(flight.delay + SPIT_MS, () => this.sound.play('apricornPop'));
      this.after(flight.delay + FLIGHT_MS - WHISTLE_MS, () => this.sound.play('bagDrop'));
      this.after(flight.delay + FLIGHT_MS, () => this.arrivals.update((count) => count + 1));
    }
    const last = flights[flights.length - 1].delay + FLIGHT_MS;
    this.after(last, done);
    const ids = new Set(flights.map(({ id }) => id));
    this.after(last + BAG_LINGER_MS, () =>
      this.flights.update((current) => current.filter(({ id }) => !ids.has(id))),
    );
  }

  private flightOf(itemId: string, delay: number): Flight {
    const slot = this.farm.trees().find((tree) => tree.itemId === itemId)?.slot ?? 0;
    const tree = this.host.nativeElement
      .querySelector(`[data-tree="${slot}"] app-bonguri-tree`)
      ?.getBoundingClientRect();
    const bag = this.bag()?.nativeElement.getBoundingClientRect();
    // Where the picture of the tree has its apricorn
    const size = (tree?.width ?? 0) * 0.31;
    const x = (tree?.left ?? 0) + (tree?.width ?? 0) * 0.35;
    const y = (tree?.top ?? 0) + (tree?.height ?? 0) * 0.125;
    return {
      id: this.nextFlight++,
      slot,
      itemId,
      x,
      y,
      size,
      dx: (bag ? bag.left + bag.width / 2 - size / 2 : x) - x,
      dy: (bag ? bag.top + bag.height / 2 - size / 2 : y) - y,
      delay,
    };
  }

  private after(ms: number, action: () => void): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      action();
    }, ms);
    this.timers.add(timer);
  }
}
