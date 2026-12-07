import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { MoneyEffectsService } from './money-effects.service';
import { PurchaseEffectDirective } from './purchase-effect.directive';

@Component({
  template: `<article appPurchaseEffect #effect="purchaseEffect">Poké Ball</article>`,
  imports: [PurchaseEffectDirective],
})
class ShopItemComponent {
  readonly effect = viewChild.required(PurchaseEffectDirective);
}

describe('PurchaseEffectDirective', () => {
  it('celebrates a purchase on the item it marks', async () => {
    const spend = vi.spyOn(TestBed.inject(MoneyEffectsService), 'spend').mockReturnValue();
    const fixture = TestBed.createComponent(ShopItemComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    fixture.componentInstance.effect().play(200);

    expect(spend).toHaveBeenCalledWith(element.querySelector('article'), 200);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
