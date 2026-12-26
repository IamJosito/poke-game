import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * What a screen or a list shows when it has nothing: a card with an icon (`emptyIcon`), a
 * title, one sentence and the main action (`emptyAction`) that fills it.
 */
@Component({
  selector: 'app-empty-state',
  template: `
    <div class="pg-slot pg-vac !gap-2 !p-[22px] text-center" data-empty-state>
      <div class="flex h-12 shrink-0 items-center justify-center">
        <ng-content select="[emptyIcon]" />
      </div>
      <div class="flex min-w-0 flex-1 flex-col gap-1" data-empty-text>
        <h3 class="text-white">{{ heading() }}</h3>
        <p class="pg-mut">{{ message() }}</p>
      </div>
      <ng-content select="[emptyAction]" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmptyStateComponent {
  readonly heading = input.required<string>();
  readonly message = input.required<string>();
}
