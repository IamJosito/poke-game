import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  ViewEncapsulation,
} from '@angular/core';
import { SideId } from '../models/battle.model';
import { LanguageService } from '../services/language.service';

/** An ability being announced */
export type AbilityBanner = {
  id: number;
  side: SideId;
  name: string;
  ability: string;
  icon: string;
};

/** The card that slides in from the side of its Pokémon when an ability acts */
@Component({
  selector: 'app-ability-banner',
  template:
    '<img [src]="banner().icon" alt="" /><div><p class="pk">{{ banner().name }}</p><b>{{ banner().ability }}</b></div>',
  styleUrl: './ability-banner.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'hb-ban',
    role: 'status',
    '[class.l]': "banner().side === 'RIVAL'",
    '[class.r]': "banner().side === 'PLAYER'",
    '[attr.aria-label]': 'label()',
  },
})
export class AbilityBannerComponent {
  private readonly language = inject(LanguageService);
  readonly banner = input.required<AbilityBanner>();

  protected readonly label = computed(() => {
    const { name, ability } = this.banner();
    return this.language.translate('battle.abilityBanner', { name, ability });
  });
}
