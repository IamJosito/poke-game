import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslationKey } from '../i18n/translations';
import { BattleZone, ZoneId } from '../models/battle-zone.model';
import { PokemonType } from '../models/pokemon-detail.model';
import { LanguageService } from '../services/language.service';
import { EmptyStateComponent } from '../shared/EmptyState/empty-state';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { formatMultiplier } from '../shared/Reputation/Tiers/format-multiplier';
import { TiersDialogComponent } from '../shared/Reputation/Tiers/tiers-dialog';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../shared/TypeLabel/type-label';
import { AuthStore } from '../store/auth.store';
import { BattleZoneStore } from '../store/battle-zone.store';
import { findNpc } from '../Trainer/catalog/rivals';
import { LureDialogComponent } from './lure-dialog';
import { WhistleDialogComponent } from './whistle-dialog';

/** What is fought in the zones: the wild Pokémon of the tall grass or the trainers */
export type ZoneMode = 'wild' | 'trainers';

/**
 * The zones of the battles, at /battles/wild and /battles/trainers: the eight of them and the card
 * of the chosen one, with the way into it or the reputation it asks for.
 */
@Component({
  selector: 'app-battle-zones',
  templateUrl: './battle-zones.component.html',
  styleUrl: './battle-zones.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EmptyStateComponent,
    LureDialogComponent,
    PgIconComponent,
    RouterLink,
    ScreenComponent,
    TiersDialogComponent,
    TranslatePipe,
    TypeLabelComponent,
    WhistleDialogComponent,
  ],
  // Each visit asks for the zones again
  providers: [BattleZoneStore],
})
export class BattleZonesComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly store = inject(BattleZoneStore);
  private readonly language = inject(LanguageService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly router = inject(Router);

  protected readonly mode: ZoneMode = inject(ActivatedRoute).snapshot.data['mode'];
  protected readonly heading: TranslationKey = `zones.${this.mode}`;

  protected readonly zones = computed(() =>
    (this.store.list()?.zones ?? []).map((zone) => ({
      ...zone,
      name: this.language.translate(`zoneNames.${zone.id}`),
      /** What a screen reader says of it, as the picture and the tag only show it */
      label: (zone.open
        ? zone.isNew
          ? 'zones.labelNew'
          : 'zones.label'
        : 'zones.labelLocked') as TranslationKey,
      hardness: `zoneDifficulties.${zone.difficulty}` as TranslationKey,
    })),
  );

  /** The zone pressed; until then, the last one open, which is also the newest */
  private readonly chosen = signal<ZoneId | null>(null);
  protected readonly zone = computed(
    () =>
      this.zones().find(({ id }) => id === this.chosen()) ??
      this.zones()
        .filter(({ open }) => open)
        .at(-1),
  );

  protected readonly legendariesFrom = computed(
    () => this.zones().find(({ legendaries }) => legendaries)?.number ?? null,
  );
  protected readonly trainers = computed(() => {
    const language = this.language.language();
    const names = (this.zone()?.trainers ?? []).map((id) => findNpc(id)?.name[language] ?? id);
    // British, for a list with no comma before the last one
    return new Intl.ListFormat(language === 'en' ? 'en-GB' : language).format(names);
  });
  /** How much of the reputation the chosen zone asks for the trainer has */
  protected readonly reputation = computed(() => {
    const level = this.store.list()?.reputationLevel ?? 1;
    const needed = this.zone()?.reputation ?? 1;
    return { level, needed, percent: Math.min(100, Math.round((level / needed) * 100)) };
  });

  /** What the reputation of the next win would be multiplied by */
  protected readonly multiplier = computed(() =>
    formatMultiplier(this.store.list()?.reputationMultiplier ?? 10, this.language.language()),
  );
  /** The table of the multipliers is open */
  protected readonly table = signal(false);

  /** The notices closed; with several zones just open, the next one comes after each */
  private readonly told = signal(0);
  protected readonly opened = computed(
    () => this.zones().filter(({ isNew }) => isNew)[this.told()] ?? null,
  );

  /** What the upgrades of the shiny shop put on the card of the tall grass, if any is bought */
  protected readonly upgrades = computed(() => {
    const list = this.store.list();
    const zone = this.zone();
    if (this.mode !== 'wild' || !list || !zone) {
      return null;
    }
    const { lures, whistlesLeft } = list;
    if (!lures && whistlesLeft === undefined) {
      return null;
    }
    const lure = lures?.[zone.id] ?? null;
    return {
      lure: lures
        ? {
            type: lure,
            hint: lure
              ? this.language.translate('zones.lureSet', {
                  type: this.language.translate(`types.${lure}`),
                })
              : this.language.translate('zones.lureHint'),
          }
        : null,
      whistle: whistlesLeft === undefined ? null : { left: whistlesLeft },
    };
  });
  /** «in the Coast», for what the dialogs of the zone say */
  protected readonly where = computed(() => {
    const zone = this.zone();
    return zone ? this.language.translate(`zoneIn.${zone.id}`) : '';
  });
  protected readonly dialog = signal<'lure' | 'whistle' | null>(null);
  protected readonly lureFailed = signal(false);

  constructor() {
    effect(() => {
      if (this.authStore.isLoggedIn()) {
        untracked(() => void this.store.load());
      }
    });
  }

  protected choose(zone: BattleZone): void {
    this.chosen.set(zone.id);
  }

  protected openDialog(dialog: 'lure' | 'whistle'): void {
    this.lureFailed.set(false);
    this.dialog.set(dialog);
  }

  protected async putLure(type: PokemonType): Promise<void> {
    this.lureFailed.set(false);
    if (await this.store.putLure(this.zone()!.id, type)) {
      this.dialog.set(null);
    } else {
      this.lureFailed.set(true);
    }
  }

  /** The battle screen blows the whistle, as it is the one that starts the battle */
  protected callSpecies(species: number): void {
    this.dialog.set(null);
    void this.router.navigate(['/battle'], {
      queryParams: { mode: 'wild', zone: this.zone()!.id, species },
    });
  }

  protected closeNotice(): void {
    this.told.update((told) => told + 1);
    if (!this.opened()) {
      // The button pressed is gone, so the keyboard goes on from the zones
      this.host.nativeElement.querySelector<HTMLElement>('[data-zone][aria-pressed=true]')?.focus();
    }
  }
}
