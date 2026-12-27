import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  ViewEncapsulation,
} from '@angular/core';
import { MedalComponent } from '../shared/Medal/medal';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';

/** The gym medal just won, over the whole scene. Its light is that of a caught Pokémon */
@Component({
  selector: 'app-gym-medal',
  template: `
    <div [class]="'bt-caught bt-medal ' + scene()" data-medal>
      <div class="bt-caught-mon">
        <span class="pg-rays" aria-hidden="true"></span>
        <app-medal class="pg-flota" [number]="number()" [size]="size()" />
      </div>
      <span class="pg-tag pg-vi absolute left-1/2 top-4 -translate-x-1/2 text-base">{{
        'gyms.firstVictory' | translate
      }}</span>
      <span
        class="pg-tag pg-gold absolute bottom-6 left-1/2 -translate-x-1/2 font-extrabold shadow-[0_4px_0_#8a5a05] [padding:5px_20px]"
        [class]="phone() ? 'text-[18px]' : 'text-[22px]'"
        data-stamp
        >{{
          (hard() ? 'gyms.medalWonHard' : 'gyms.medalWon') | translate: { number: number() }
        }}</span
      >
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MedalComponent, TranslatePipe],
  host: { class: 'contents' },
})
export class GymMedalComponent {
  readonly number = input.required<number>();
  /** Of the hard league */
  readonly hard = input(false);
  /** The background of the battle */
  readonly scene = input.required<string>();
  readonly phone = input(false);

  protected readonly size = computed(() => (this.phone() ? 160 : 224));
}
