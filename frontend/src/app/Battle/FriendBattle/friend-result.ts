import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  ViewEncapsulation,
} from '@angular/core';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

/**
 * Who has won a battle against a friend, in the block under the scene, which is as big in both
 * cases. What the battle gives is projected between the title and the way back.
 */
@Component({
  selector: 'app-friend-result',
  template: `
    <div
      class="flex min-w-0 items-center gap-2.5"
      [class.w-[270px]]="!phone()"
      [class.shrink-0]="!phone()"
    >
      @if (won()) {
        <img
          src="/assets/ui/sprites/trofeo.png"
          alt=""
          width="48"
          height="48"
          class="pg-pixel h-12 w-12 shrink-0"
        />
      } @else {
        <app-pg-icon name="close" [size]="48" />
      }
      <h2
        class="m-0 min-w-0 break-words font-extrabold leading-tight"
        [style.font-size.px]="phone() ? (won() ? 24 : 22) : 23"
      >
        {{ (won() ? 'friendBattle.won' : 'friendBattle.lostTo') | translate: { name: friend() } }}
      </h2>
    </div>
    <div class="min-h-0 min-w-0 flex-1"><ng-content /></div>
    <button
      type="button"
      class="pg-btn"
      [class.pg-full]="phone()"
      [class.w-[180px]]="!phone()"
      [class.pg-zz]="!ready()"
      style="min-height: 48px"
      [disabled]="!ready()"
      (click)="closed.emit()"
      data-close-battle
    >
      {{ 'common.back' | translate }}
    </button>
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe],
  host: { class: 'pg-out', role: 'status', 'data-bt': 'card' },
})
export class FriendResultComponent {
  readonly friend = input.required<string>();
  readonly won = input.required<boolean>();
  /** The way back waits, dimmed, until the end of the battle has been seen */
  readonly ready = input(false);
  readonly phone = input(false);
  readonly closed = output<void>();
}
