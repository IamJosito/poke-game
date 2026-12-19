import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { faLock } from '@fortawesome/free-solid-svg-icons/faLock';
import { Reputation } from '../../models/reputation.model';
import { IconComponent } from '../Icon/icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/**
 * The level of the reputation and how far it is from the next one, in the colour of the text
 * around it, so every design of the trainer card and the title bar can hold it; the dialog shows
 * it big. A locked reputation shows a padlock and a grey bar.
 */
@Component({
  selector: 'app-reputation-bar',
  templateUrl: './reputation-bar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TranslatePipe],
  host: { class: 'block min-w-0' },
})
export class ReputationBarComponent {
  readonly reputation = input.required<Reputation>();
  /** Without the numbers, for the title bar */
  readonly compact = input(false);

  /** Tall, with the level written over it, for the dialog */
  readonly big = input(false);

  protected readonly icon = faLock;
  /** Share of the way to the next level, from 0 to 100; the last level is full */
  protected readonly percent = computed(() => {
    const { points, next } = this.reputation();
    return next ? Math.min(100, Math.max(0, Math.round((points / next) * 100))) : 100;
  });
}
