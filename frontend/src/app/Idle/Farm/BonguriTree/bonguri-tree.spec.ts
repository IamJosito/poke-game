import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../../testing/html';
import { apricornColors } from './bonguri-art';
import { BonguriTreeComponent } from './bonguri-tree';

describe('BonguriTreeComponent', () => {
  it('shows the picture of its colour once its apricorn has grown', async () => {
    const fixture = TestBed.createComponent(BonguriTreeComponent);
    fixture.componentRef.setInput('itemId', 'blue-apricorn');
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('img')!.getAttribute('src')).toBe('assets/apricorn/bare-tree.gif');
    expect(element.querySelector('source')!.getAttribute('srcset')).toBe(
      'assets/apricorn/bare-tree.png',
    );

    fixture.componentRef.setInput('ripe', true);
    await fixture.whenStable();
    expect(element.querySelector('img')!.getAttribute('src')).toBe(
      'assets/apricorn/blue-apricorn-no-bg.gif',
    );
    expect(element.querySelector('source')!.getAttribute('srcset')).toBe(
      'assets/apricorn/blue-apricorn.png',
    );
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('has a colour for an apricorn it does not know', () => {
    expect(apricornColors('new-apricorn')).toEqual(apricornColors('red-apricorn'));
  });
});
