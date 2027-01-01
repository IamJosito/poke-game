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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslationKey } from '../i18n/translations';
import { BattleZone, ZoneId } from '../models/battle-zone.model';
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
    PgIconComponent,
    RouterLink,
    ScreenComponent,
    TiersDialogComponent,
    TranslatePipe,
    TypeLabelComponent,
  ],
  // Each visit asks for the zones again
  providers: [BattleZoneStore],
})
export class BattleZonesComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly store = inject(BattleZoneStore);
  private readonly language = inject(LanguageService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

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

  protected closeNotice(): void {
    this.told.update((told) => told + 1);
    if (!this.opened()) {
      // The button pressed is gone, so the keyboard goes on from the zones
      this.host.nativeElement.querySelector<HTMLElement>('[data-zone][aria-pressed=true]')?.focus();
    }
  }
}
