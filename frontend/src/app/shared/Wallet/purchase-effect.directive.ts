import { Directive, ElementRef, inject } from '@angular/core';
import { MoneyEffectsService } from './money-effects.service';

/**
 * Marks what can be bought, so the purchase can be celebrated on it: it shines and coins leave the
 * wallet towards it, with a sound.
 *
 * ```html
 * <article appPurchaseEffect #effect="purchaseEffect">…</article>
 * <button (click)="buy().then(() => effect.play(price))">Buy</button>
 * ```
 */
@Directive({
  selector: '[appPurchaseEffect]',
  exportAs: 'purchaseEffect',
})
export class PurchaseEffectDirective {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly effects = inject(MoneyEffectsService);

  /** Call it once the server has confirmed the purchase */
  play(pokedollars: number): void {
    this.effects.spend(this.element.nativeElement, pokedollars);
  }
}
