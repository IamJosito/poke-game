import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Card surface: a title, its content and, at the foot, its actions (`cardActions`), the
 * second one first and the main one on the right. It is painted with the colours of the theme.
 */
@Component({
  selector: 'app-card',
  template: `
    <article
      class="trainer-card card-surface auth-card flex flex-col gap-3"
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
}
