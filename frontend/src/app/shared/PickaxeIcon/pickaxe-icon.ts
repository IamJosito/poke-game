import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PickaxeId } from '../../models/mine.model';

/** The file of the picture of each pickaxe */
const FILES: Record<PickaxeId, string> = {
  wood: 'madera',
  copper: 'cobre',
  iron: 'hierro',
  gold: 'oro',
  diamond: 'diamante',
  fragment: 'fragmento',
};

/** Decorative picture of a pickaxe, as big as the box it is in and never stretched */
@Component({
  selector: 'app-pickaxe-icon',
  template: `<img
    [src]="src()"
    alt=""
    draggable="false"
    class="h-full w-full object-contain [image-rendering:pixelated]"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', 'aria-hidden': 'true' },
})
export class PickaxeIconComponent {
  readonly pickaxe = input.required<PickaxeId>();

  protected readonly src = computed(() => `/assets/ui/sprites/pico-${FILES[this.pickaxe()]}.png`);
}
