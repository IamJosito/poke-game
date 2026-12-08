import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { findCardStyle } from '../../Trainer/catalog/catalog';
import { TrainerStore } from '../../store/trainer.store';

/** Group of settings, on a trainer card painted with the style the trainer chose */
@Component({
  selector: 'app-settings-card',
  template: `
    @let colors = cardStyle().colors;
    <article
      class="trainer-card auth-card flex flex-col gap-4 rounded-3xl border-8 border-black p-4 text-white shadow-2xl sm:p-5"
      [style.--card-background]="colors.background"
      [style.--card-accent]="colors.accent"
      [style.--card-row]="colors.row"
      [style.--card-ink]="colors.ink"
      [attr.data-style]="cardStyle().id"
      [attr.aria-labelledby]="headingId()"
    >
      <h2 [id]="headingId()" class="text-xl font-bold uppercase text-[var(--card-accent)]">
        {{ heading() }}
      </h2>
      <ng-content />
    </article>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsCardComponent {
  readonly heading = input.required<string>();
  /** Id of the heading, which names the card */
  readonly headingId = input.required<string>();

  private readonly trainerStore = inject(TrainerStore);
  protected readonly cardStyle = computed(() => findCardStyle(this.trainerStore.cardStyleId()));
}
