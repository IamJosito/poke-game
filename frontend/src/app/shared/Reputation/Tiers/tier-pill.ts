import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { ReputationBoost } from '../../../models/reputation.model';
import { LanguageService } from '../../../services/language.service';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { formatMultiplier } from './format-multiplier';

/** How long it stays */
export const TIER_PILL_MS = 2000;

/** Those already told: a scene built again with the same answer does not tell it twice */
const told = new WeakSet<ReputationBoost>();

/**
 * The little tag at the top left of a scene that says, for a moment, that the win or the capture just
 * made has reached a new tier of the reputation multiplier. Whoever uses it places it.
 */
@Component({
  selector: 'app-tier-pill',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Always there, so screen readers hear what appears in it
  host: { role: 'status', class: 'pointer-events-none leading-[0]' },
  template: `
    @if (shown(); as boost) {
      @let values = { streak: boost.streak, multiplier: multiplier() };
      <span
        class="pg-tag pg-gold !px-[11px] !py-1 text-[14px] !leading-[1.3] tabular-nums shadow-[0_3px_8px_rgba(0,0,0,0.35)] md:!px-3.5 md:!py-[5px] md:!text-[15px]"
        [attr.aria-label]="'reputation.boostLabel' | translate: values"
        data-tier-pill
      >
        <span class="max-md:hidden">{{ 'reputation.boostPill' | translate: values }}</span>
        <span class="md:hidden">{{ 'reputation.boostPillShort' | translate: values }}</span>
      </span>
    }
  `,
})
export class TierPillComponent {
  private readonly language = inject(LanguageService);

  readonly boost = input<ReputationBoost | null | undefined>(null);

  protected readonly shown = signal<ReputationBoost | null>(null);
  protected readonly multiplier = computed(() =>
    formatMultiplier(this.shown()?.multiplier ?? 10, this.language.language()),
  );

  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const boost = this.boost();
      untracked(() => this.tell(boost));
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  private tell(boost: ReputationBoost | null | undefined): void {
    if (!boost) {
      clearTimeout(this.timer);
      this.shown.set(null);
    } else if (boost.tierUp && !told.has(boost)) {
      told.add(boost);
      clearTimeout(this.timer);
      this.shown.set(boost);
      this.timer = setTimeout(() => this.shown.set(null), TIER_PILL_MS);
    }
  }
}
