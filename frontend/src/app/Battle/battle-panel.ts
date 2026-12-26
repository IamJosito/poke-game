import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  output,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { heldItem } from '../catalog/held-items';
import { PokedexCatalog } from '../catalog/pokedex-catalog';
import { TranslationKey } from '../i18n/translations';
import { BattleMember, BattleStat, SideId, StatusId } from '../models/battle.model';
import { LanguageService } from '../services/language.service';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { SegmentedControlComponent } from '../shared/SegmentedControl/segmented-control';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { itemSummary } from '../Shop/ItemShelf/item-summary';
import { STAT_NAMES, STATUS_STYLES } from './battle-view';

const MAX_STAGE = 6;

/** What a stage multiplies its stat by: accuracy and evasion change less than the others */
export function stageFactor(stat: BattleStat, stage: number): number {
  const base = stat === 'ACCURACY' || stat === 'EVASION' ? 3 : 2;
  return (base + Math.max(stage, 0)) / (base + Math.max(-stage, 0));
}

/**
 * «Stat changes»: the stages of the two that are fighting, their status and what is known of the item
 * of each one. Looking at it costs no turn. A sheet on phones
 */
@Component({
  selector: 'app-battle-panel',
  templateUrl: './battle-panel.html',
  styleUrl: './battle-panel.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HeldItemIconComponent, PgIconComponent, SegmentedControlComponent, TranslatePipe],
})
export class BattlePanelComponent {
  private readonly translations = inject(LanguageService);

  readonly player = input.required<BattleMember>();
  readonly rival = input.required<BattleMember>();
  readonly playerName = input.required<string>();
  readonly rivalName = input.required<string>();
  /** Whose changes are shown */
  readonly side = model.required<SideId>();
  readonly phone = input(false);
  readonly catalog = input<PokedexCatalog | null>(null);
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly places = Array.from({ length: MAX_STAGE }, (_, index) => index);

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected readonly sides = computed(() => [
    { id: 'PLAYER', label: this.playerName() },
    {
      id: 'RIVAL',
      label: this.translations.translate('battlePanel.rival', { name: this.rivalName() }),
    },
  ]);

  private readonly member = computed(() =>
    this.side() === 'PLAYER' ? this.player() : this.rival(),
  );

  protected readonly rows = computed(() => {
    const stages = this.member().stages ?? {};
    const format = new Intl.NumberFormat(this.translations.language(), {
      maximumFractionDigits: 2,
    });
    return (Object.keys(STAT_NAMES) as BattleStat[]).map((stat) => {
      const stage = stages[stat] ?? 0;
      return {
        stat,
        nameKey: `battlePanel.${STAT_NAMES[stat]}` as TranslationKey,
        stage,
        filled: Math.abs(stage),
        text: stage > 0 ? `+${stage}` : stage < 0 ? `−${-stage}` : '0',
        factor: format.format(stageFactor(stat, stage)),
      };
    });
  });

  protected readonly item = computed(() => {
    const { heldItem: held, spentItem } = this.member();
    const id = held ?? spentItem;
    if (!id) {
      return null;
    }
    const language = this.translations.language();
    const known = heldItem(id);
    return {
      id,
      spent: !held,
      name: known?.name[language] ?? id.replaceAll('-', ' '),
      does: itemSummary(id, language) ?? known?.description[language] ?? '',
    };
  });

  /** Something of either of the two is not as it was, so there is a place to tell it */
  protected readonly changed = computed(() =>
    [this.player(), this.rival()].some(({ ability, altered }) => ability || altered?.length),
  );

  /** The ability a move has given it */
  protected readonly ability = computed(() => {
    const id = this.member().ability;
    const known = id && this.catalog()?.abilities[id]?.[this.translations.language()];
    return id === 'simple'
      ? this.translations.translate('battleAbilityNames.simple')
      : known || id?.replaceAll('-', ' ');
  });

  /** The stats a move has swapped or shared: what they were and what they are now, if it is told */
  protected readonly altered = computed(() =>
    (this.member().altered ?? []).map(({ stat, from, to }) => ({
      stat,
      nameKey: `battlePanel.${STAT_NAMES[stat]}` as TranslationKey,
      from,
      to,
    })),
  );

  protected readonly problems = computed(() => {
    const { status, confused } = this.member();
    const problems: StatusId[] = [
      ...(status ? [status] : []),
      ...(confused ? ['CONFUSION'] : []),
    ] as StatusId[];
    return problems.map((id) => ({
      id,
      nameKey: `battlePanel.${id}` as TranslationKey,
      // The confusion has no tag of its own
      tagKey: id === 'CONFUSION' ? null : (`battleStatusTag.${id}` as TranslationKey),
      style: STATUS_STYLES[id],
    }));
  });

  /** What the moves have left on it, with the turns it has left */
  protected readonly lasting = computed(() =>
    (this.member().lasting ?? []).map(({ id, turns }) => ({
      id,
      tag: this.translations.translate(`battleLastingTag.${id}`),
      name: this.translations.translate(`battleLasting.${id}`),
      turns: turns
        ? this.translations.translate(turns === 1 ? 'battlePanel.lastTurn' : 'battlePanel.turns', {
            count: turns,
          })
        : '',
    })),
  );

  protected choose(side: string): void {
    this.side.set(side as SideId);
  }

  protected cancel(event: Event): void {
    event.preventDefault();
    this.closed.emit();
  }
}
