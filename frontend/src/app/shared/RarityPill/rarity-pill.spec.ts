import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { RarityPillComponent } from './rarity-pill';

describe('RarityPillComponent', () => {
  it('names the rarity on its colour', async () => {
    const fixture = TestBed.createComponent(RarityPillComponent);
    fixture.componentRef.setInput('rarity', 'legendary');
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent.trim()).toBe('Legendary');
    expect(snapshotHtml(fixture.nativeElement)).toMatchSnapshot();
  });
});
