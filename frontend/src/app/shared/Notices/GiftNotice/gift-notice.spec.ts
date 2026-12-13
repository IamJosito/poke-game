import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Notice } from '../../../models/notice.model';
import { FIRST_GENERATION_URL } from '../../../services/pokemon.service';
import { snapshotHtml } from '../../../testing/html';
import { pokemonListResponse } from '../../../testing/pokemon';
import { GiftNoticeComponent } from './gift-notice';

const at = '2026-12-01T10:00:00Z';
const NOTICES: Notice[] = [
  { id: 1, createdAt: at, kind: 'GIFT', itemId: 'great-ball', quantity: 3 },
  { id: 2, createdAt: at, kind: 'GIFT', itemId: 'cheri-berry', quantity: 2 },
  { id: 3, createdAt: at, kind: 'GIFT', currency: 'pokedollars', quantity: 1500 },
  { id: 4, createdAt: at, kind: 'GIFT', currency: 'shinyTokens', quantity: 1 },
  { id: 5, createdAt: at, kind: 'GIFT', pokemonId: 2, shiny: true },
  { id: 6, createdAt: at, kind: 'GIFT', pokemonId: 1, shiny: false },
  { id: 7, createdAt: at, kind: 'GIFT', itemId: 'great-ball', quantity: 4 },
  { id: 8, createdAt: at, kind: 'GIFT', pokemonId: 150 },
  { id: 9, createdAt: at, kind: 'GIFT', itemId: 'mystery-box', quantity: 1 },
  { id: 10, createdAt: at, kind: 'GIFT' },
];

describe('GiftNoticeComponent', () => {
  async function setup(notices: Notice[] = NOTICES) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(GiftNoticeComponent);
    fixture.componentRef.setInput('notices', notices);
    TestBed.tick();
    TestBed.inject(HttpTestingController)
      .expectOne(FIRST_GENERATION_URL)
      .flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    await fixture.whenStable();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    const element = fixture.nativeElement as HTMLElement;
    const line = (key: string) =>
      element.querySelector(`[data-gift="${key}"]`)!.textContent!.replace(/\s+/g, ' ').trim();
    return { element, closed, line };
  }

  it('lists everything received, the same thing once with its amounts added up', async () => {
    const { element, line } = await setup();
    expect(element.querySelector('h2')!.textContent).toContain('You got a gift!');
    expect(line('item:great-ball')).toBe('Great Ball ×7');
    expect(line('item:cheri-berry')).toBe('Cheri Berry ×2');
    expect(line('currency:pokedollars')).toBe('₽ Pokédollars ×1,500');
    expect(line('currency:shinyTokens')).toBe('✦ Shiny tokens ×1');
    expect(line('pokemon:2:true')).toBe('Ivysaur ✨×1');
    expect(line('pokemon:1:false')).toBe('Bulbasaur ×1');
    expect(line('pokemon:150:false')).toBe('#150 ×1');
    expect(line('item:mystery-box')).toBe('mystery-box ×1');
    expect(element.querySelectorAll('[data-gift]')).toHaveLength(8);
    expect(
      element.querySelector('[data-gift="pokemon:2:true"] img')!.getAttribute('src'),
    ).toContain('/shiny/2.png');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('lists everything a batch brought in its one notice', async () => {
    const { element, line } = await setup([
      {
        id: 1,
        createdAt: at,
        kind: 'GIFT',
        resources: [
          { itemId: 'great-ball', quantity: 10 },
          { currency: 'pokedollars', quantity: 100 },
          { pokemonId: 2, shiny: true, quantity: 3 },
        ],
      },
    ]);
    expect(line('item:great-ball')).toBe('Great Ball ×10');
    expect(line('currency:pokedollars')).toBe('₽ Pokédollars ×100');
    expect(line('pokemon:2:true')).toBe('Ivysaur ✨×3');
    expect(element.querySelectorAll('[data-gift]')).toHaveLength(3);
  });

  it('closes with its button or with Escape', async () => {
    const { element, closed } = await setup(NOTICES.slice(0, 1));
    element.querySelector<HTMLButtonElement>('[data-close]')!.click();
    expect(element.querySelector('[data-close]')!.textContent!.trim()).toBe('Great!');
    const escape = new Event('cancel', { cancelable: true });
    element.querySelector('dialog')!.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(closed).toHaveBeenCalledTimes(2);
  });
});
