import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { findCardStyle } from '../../Trainer/catalog/catalog';
import { TrainerStore } from '../../store/trainer.store';

/**
 * Card surface: a title, its content and, at the foot, its actions (`cardActions`), the
 * second one first and the main one on the right. It is painted with the style of trainer
 * card the trainer chose.
 */
@Component({
  selector: 'app-card',
  template: `
    @let colors = cardStyle().colors;
    <article
      class="trainer-card card-surface auth-card flex flex-col gap-3"
      [style.--card-background]="colors.background"
      [style.--card-accent]="colors.accent"
      [style.--card-row]="colors.row"
      [style.--card-ink]="colors.ink"
      [attr.data-style]="cardStyle().id"
      [attr.aria-labelledby]="headingId()"
    >
      <h2 [id]="headingId()" class="card-title">
        {{ heading() }}
      </h2>
      <ng-content />
      <div class="flex flex-wrap items-center justify-end gap-2 empty:hidden" data-card-actions>
        <ng-content select="[cardActions]" />
      </div>
    </article>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardComponent {
  readonly heading = input.required<string>();
  /** Id of the heading, which names the card */
  readonly headingId = input.required<string>();

  private readonly trainerStore = inject(TrainerStore);
  protected readonly cardStyle = computed(() => findCardStyle(this.trainerStore.cardStyleId()));
}
