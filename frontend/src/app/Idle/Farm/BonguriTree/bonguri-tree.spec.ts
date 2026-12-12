import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../../testing/html';
import { apricornColors } from './bonguri-art';
import { BonguriTreeComponent } from './bonguri-tree';

describe('BonguriTreeComponent', () => {
  it('draws its apricorn once it has grown', async () => {
    const fixture = TestBed.createComponent(BonguriTreeComponent);
    fixture.componentRef.setInput('itemId', 'blue-apricorn');
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-bonguri-sprite')).toBeNull();

    fixture.componentRef.setInput('ripe', true);
    await fixture.whenStable();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('has a colour for an apricorn it does not know', () => {
    expect(apricornColors('new-apricorn')).toEqual(apricornColors('red-apricorn'));
  });
});
