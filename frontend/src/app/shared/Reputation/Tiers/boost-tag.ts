import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ReputationBoost } from '../../../models/reputation.model';
import { LanguageService } from '../../../services/language.service';
import { formatMultiplier } from './format-multiplier';

/** The «×2» after the label of the reputation a battle or a capture gave; nothing if it was not multiplied */
@Component({
  selector: 'app-boost-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (multiplier(); as multiplier) {
      &ngsp;<b class="text-[#8a5a00]" data-boost>×{{ multiplier }}</b>
    }
  `,
})
export class BoostTagComponent {
  private readonly language = inject(LanguageService);

  readonly boost = input<ReputationBoost | null | undefined>(null);

  protected readonly multiplier = computed(() => {
    const tenths = this.boost()?.multiplier ?? 10;
    return tenths > 10 ? formatMultiplier(tenths, this.language.language()) : null;
  });
}
