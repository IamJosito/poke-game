import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * What a screen or a list shows when it has nothing: a card with an icon (`emptyIcon`), a
 * title, one sentence and the main action (`emptyAction`) that fills it. Where it sits under
 * something else, `row` lays it out in one line from sm, so it takes little height.
 */
@Component({
  selector: 'app-empty-state',
  template: `
    <div
      class="trainer-card card-surface flex flex-col items-center gap-3 text-center"
      [class.sm:flex-row]="row()"
      [class.sm:text-left]="row()"
      data-empty-state
    >
      <div class="flex h-12 shrink-0 items-center justify-center text-[var(--card-accent)]">
        <ng-content select="[emptyIcon]" />
      </div>
      <div class="flex min-w-0 flex-1 flex-col gap-1" data-empty-text>
        <p class="card-title">{{ heading() }}</p>
        <p class="text-white/90">{{ message() }}</p>
      </div>
      <ng-content select="[emptyAction]" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmptyStateComponent {
  readonly heading = input.required<string>();
  readonly message = input.required<string>();
  /** In one line from sm, icon and action at the sides */
  readonly row = input(false);
}
