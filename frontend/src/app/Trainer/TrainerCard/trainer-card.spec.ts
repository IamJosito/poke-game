import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { User } from '../../models/auth.model';
import { CAPTURES_URL } from '../../services/capture.service';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { TRAINER_URL } from '../../services/trainer.service';
import { snapshotHtml } from '../../testing/html';
import { flushInventory } from '../../testing/inventory';
import { pokemonListResponse } from '../../testing/pokemon';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { TrainerCardComponent } from './trainer-card';
import { capturesOf } from '../../testing/captures';

const ASH: User = {
  ...ASH_SESSION.user,
  createdAt: '2023-01-05T12:00:00Z',
  trainerSprite: null,
  cardStyle: null,
};

describe('TrainerCardComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup({ user = ASH, captured = [2], cosmetics = [] as string[] } = {}) {
    storeSession({ ...ASH_SESSION, user });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'minigames', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(TrainerCardComponent);
    // Focus only moves to elements of the document
    document.body.appendChild(fixture.nativeElement);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf(captured));
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    await flushInventory(http, { cosmetics });
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const card = () => element.querySelector<HTMLElement>('dialog article')!;
    const button = (selector: string) => element.querySelector<HTMLButtonElement>(selector)!;
    const press = async (selector: string) => {
      button(selector).click();
      await fixture.whenStable();
    };
    const openCharacters = () => press('[data-testid="change-character"]');
    const rows = () =>
      [...card().querySelectorAll('.card-row')].map(
        (row) =>
          `${row.querySelector('dt')!.textContent!.trim()}: ${row.querySelector('dd')!.textContent!.trim()}`,
      );
    return { fixture, element, card, button, press, openCharacters, rows, http, closed };
  }

  it('shows the data, medals, Pokémon and styles on a single card', async () => {
    const { element, card, rows } = await setup();

    expect(rows()).toEqual([
      'ID No.: 000001',
      'Name: ash',
      'Money: ₽0',
      'Pokédex: 1 Pokémon',
      'Play time: —',
      'Adventure started: 01/05/2023',
      'Hall of Fame debut: —',
    ]);
    expect(card().querySelectorAll('li[aria-label^="Medal"]')).toHaveLength(8);
    expect(
      [...card().querySelectorAll('[data-testid="caught"] li')].map((li) => li.textContent!.trim()),
    ).toEqual(['Ivysaur']);
    expect(card().querySelectorAll('[data-card-style]')).toHaveLength(4);
    // Nothing but the card inside the dialog
    expect(element.querySelector('dialog')!.children).toHaveLength(1);
    expect(snapshotHtml(card())).toMatchSnapshot();
  });

  it('says nothing about sprites without a listed artist', async () => {
    const { card } = await setup();

    expect(card().querySelector('figcaption')).toBeNull();
    expect(card().textContent).not.toContain('artist');
  });

  it('credits the artist of the chosen sprite and uses the chosen style', async () => {
    const { card } = await setup({
      user: { ...ASH, trainerSprite: 'brendan', cardStyle: 'ocean' },
    });

    expect(card().getAttribute('data-style')).toBe('ocean');
    expect(card().querySelector('figcaption')?.textContent).toContain('Sprite by hyo-oppa');
  });

  it('opens the characters in another dialog over the card, which stays as it was', async () => {
    const { element, card, button, press, rows, openCharacters, closed } = await setup();
    const picker = () => element.querySelector('app-character-picker dialog');

    expect(picker()).toBeNull();
    await openCharacters();

    expect(element.querySelectorAll('dialog')).toHaveLength(2);
    expect(card().querySelector('[data-sprite]')).toBeNull();
    expect(rows()).toHaveLength(7);

    await press('[data-testid="back-to-card"]');
    expect(picker()).toBeNull();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(button('[data-testid="change-character"]')),
    );
    expect(closed).not.toHaveBeenCalled();
  });

  it('shows the character chosen in the picker', async () => {
    const { card, press, openCharacters, http } = await setup();

    await openCharacters();
    await press('[data-sprite="lyra"]');
    http.expectOne(TRAINER_URL).flush({ ...ASH, trainerSprite: 'lyra' });

    await vi.waitFor(() =>
      expect(card().querySelector('img[alt="Lyra"]')?.getAttribute('src')).toBe(
        '/assets/trainers/lyra.png',
      ),
    );
  });

  it('changes the card style once the API saves it, without dimming the others', async () => {
    const { card, press, http } = await setup();

    await press('[data-card-style="ocean"]');
    expect(card().querySelectorAll('[data-card-style]:disabled')).toHaveLength(2);
    http.expectOne(TRAINER_URL).flush({ ...ASH, cardStyle: 'ocean' });

    await vi.waitFor(() => expect(card().getAttribute('data-style')).toBe('ocean'));
  });

  it('keeps the old look when it cannot be saved', async () => {
    const { element, card, press, http } = await setup();

    await press('[data-card-style="ocean"]');
    http.expectOne(TRAINER_URL).flush('boom', { status: 500, statusText: 'Error' });

    await vi.waitFor(() =>
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not save'),
    );
    expect(card().getAttribute('data-style')).toBe('classic');
  });

  it('locks the card styles on sale until they are bought in the shop', async () => {
    const { button } = await setup({ cosmetics: ['card-style:forest'] });

    expect(button('[data-card-style="gold"]').disabled).toBe(true);
    expect(button('[data-card-style="gold"]').textContent).toContain('₽5,000');
    expect(button('[data-card-style="gold"]').title).toBe('Buy it in the shop');
    expect(button('[data-card-style="forest"]').disabled).toBe(false);
    expect(button('[data-card-style="forest"]').textContent).not.toContain('₽');
  });

  it('closes with the X, Escape or a click outside the card', async () => {
    const { element, card, press, closed } = await setup();
    const dialog = element.querySelector('dialog')!;

    card().click();
    expect(closed).not.toHaveBeenCalled();

    await press('[data-testid="close-card"]');
    dialog.click();
    const escape = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(escape);

    expect(closed).toHaveBeenCalledTimes(3);
    expect(escape.defaultPrevented).toBe(true);
  });

  it('sends trainers without Pokémon or start date to catch some', async () => {
    const { card, rows, closed } = await setup({ user: ASH_SESSION.user as User, captured: [] });

    expect(rows()).toContain('Adventure started: —');
    const link = card().querySelector('a')!;
    expect(link.getAttribute('href')).toBe('/minigames');
    link.click();
    expect(closed).toHaveBeenCalled();
  });
});
