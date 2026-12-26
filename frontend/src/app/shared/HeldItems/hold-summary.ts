import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { PokemonCopy } from '../../models/capture.model';
import { HeldItemStore, HoldPlan } from '../../store/held-item.store';
import { BoldTextComponent } from '../BoldText/bold-text';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { HeldItemNames } from './held-item-names';

/** Why something cannot be chosen, in the few words of a list */
export const HOLD_REASONS: Record<NonNullable<HoldPlan['problem']>, TranslationKey> = {
  held: 'heldItems.holding',
  repeated: 'heldItems.inTeam',
  reserved: 'heldItems.busy',
  notOwned: 'heldItems.busy',
};

/** The same, explained; what the copy already holds needs no explaining */
const PROBLEMS: Record<NonNullable<HoldPlan['problem']>, TranslationKey | null> = {
  held: null,
  repeated: 'heldItems.repeated',
  reserved: 'heldItems.reservedNote',
  notOwned: 'heldItems.notOwned',
};

/** Says, before it is done, who gets an item, who loses it and what goes back to the bag */
@Component({
  selector: 'app-hold-summary',
  template: `
    @if (problem(); as problem) {
      <span role="status" data-problem>{{ problem | translate }}</span>
    } @else {
      <app-bold-text [key]="text().key" [params]="text().params" [plain]="['from']" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BoldTextComponent, TranslatePipe],
})
export class HoldSummaryComponent {
  private readonly store = inject(HeldItemStore);
  private readonly names = inject(HeldItemNames);

  readonly copy = input.required<PokemonCopy>();
  readonly itemId = input.required<string>();

  private readonly plan = computed(() => this.store.plan(this.copy(), this.itemId()));

  protected readonly problem = computed(() => {
    const { problem } = this.plan();
    return problem && PROBLEMS[problem];
  });

  protected readonly text = computed(
    (): { key: TranslationKey; params: Record<string, string> } => {
      const { from, problem } = this.plan();
      const copy = this.copy();
      const params: Record<string, string> = {
        name: this.names.pokemon(copy),
        item: this.names.item(this.itemId()),
      };
      if (problem === 'held') {
        return { key: 'heldItems.given', params };
      }
      if (from) {
        params['from'] = this.names.pokemon(from);
      }
      if (copy.heldItem) {
        params['back'] = this.names.item(copy.heldItem);
        return { key: from ? 'heldItems.passesBack' : 'heldItems.givesBack', params };
      }
      return { key: from ? 'heldItems.passes' : 'heldItems.gives', params };
    },
  );
}
