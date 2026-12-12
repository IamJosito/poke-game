import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { ItemPictureComponent, PictureKind } from './item-picture';

describe('ItemPictureComponent', () => {
  async function setup(kind: PictureKind, id: string, image: string | null = null) {
    const fixture = TestBed.createComponent(ItemPictureComponent);
    fixture.componentRef.setInput('kind', kind);
    fixture.componentRef.setInput('id', id);
    fixture.componentRef.setInput('image', image);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the sprite when there is one', async () => {
    const element = await setup('berry', 'cheri-berry', 'https://example.test/cheri-berry.png');

    expect(element.querySelector('img')?.getAttribute('src')).toContain('cheri-berry');
    expect(element.getAttribute('aria-hidden')).toBe('true');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('draws what has no sprite', async () => {
    const theme = await setup('theme', 'lavender');
    expect(theme.querySelector('[data-theme="lavender"]')).not.toBeNull();

    const card = await setup('card-style', 'pixel');
    expect(card.querySelector('svg')).not.toBeNull();

    const ball = await setup('ball', 'unknown-ball');
    expect(ball.querySelector('app-poke-ball')).not.toBeNull();
    expect(snapshotHtml(card)).toMatchSnapshot();
  });
});
