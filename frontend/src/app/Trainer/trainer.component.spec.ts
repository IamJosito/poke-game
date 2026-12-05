import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { User } from '../models/auth.model';
import { AUTH_URL } from '../services/auth.service';
import { CAPTURES_URL } from '../services/capture.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { TRAINER_URL } from '../services/trainer.service';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { ASH_SESSION, storeSession } from '../testing/session';
import { TrainerComponent } from './trainer.component';

const ASH: User = {
  ...ASH_SESSION.user,
  createdAt: '2023-01-05T12:00:00Z',
  trainerSprite: null,
  cardStyle: null,
};

describe('TrainerComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup({ user = ASH, captured = [2] } = {}) {
    storeSession({ ...ASH_SESSION, user });
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(TrainerComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${AUTH_URL}/me`).flush(user);
    http.expectOne(CAPTURES_URL).flush({ pokemonIds: captured });
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const card = () => element.querySelector('app-trainer-card article')!;
    const button = (selector: string) => element.querySelector<HTMLButtonElement>(selector)!;
    const press = async (selector: string) => {
      button(selector).click();
      await fixture.whenStable();
    };
    const rows = () =>
      [...card().querySelectorAll('.card-row')].map(
        (row) =>
          `${row.querySelector('dt')!.textContent!.trim()}: ${row.querySelector('dd')!.textContent!.trim()}`,
      );
    return { fixture, element, card, button, press, rows, http };
  }

  it('shows the card of the trainer', async () => {
    const { card, rows } = await setup();

    expect(rows()).toEqual([
      'ID No.: 000001',
      'Name: ash',
      'Money: ₽0',
      'Pokédex: 1 Pokémon',
      'Play time: —',
      'Adventure started: 01/05/2023',
      'Hall of Fame debut: —',
    ]);
    expect(card().querySelector('figcaption')?.textContent).toContain('no artist listed');
    expect(snapshotHtml(card() as HTMLElement)).toMatchSnapshot();
  });

  it('credits the artist of the chosen sprite and uses the chosen style', async () => {
    const { card, element } = await setup({
      user: { ...ASH, trainerSprite: 'brendan', cardStyle: 'ocean' },
    });

    expect(card().getAttribute('data-style')).toBe('ocean');
    expect(card().querySelector('figcaption')?.textContent).toContain('Sprite by hyo-oppa');
    expect(element.querySelector('[data-sprite="brendan"]')?.textContent).toContain('hyo-oppa');
  });

  it('turns the card to see the medals and the caught Pokémon', async () => {
    const { card, press } = await setup();

    await press('[data-face="medals"]');
    expect(card().querySelectorAll('li')).toHaveLength(8);
    expect(snapshotHtml(card() as HTMLElement)).toMatchSnapshot();

    await press('[data-face="pokemon"]');
    expect([...card().querySelectorAll('li')].map((li) => li.textContent!.trim())).toEqual([
      'Ivysaur',
    ]);
    expect(snapshotHtml(card() as HTMLElement)).toMatchSnapshot();
  });

  it('sends trainers without Pokémon or start date to catch some', async () => {
    const { card, press, rows } = await setup({ user: ASH_SESSION.user as User, captured: [] });

    expect(rows()).toContain('Adventure started: —');
    await press('[data-face="pokemon"]');
    expect(card().querySelector('a')?.getAttribute('href')).toBe('/minigames');
  });

  it('changes the character and the card style once the API saves them', async () => {
    const { fixture, card, button, press, http } = await setup();

    await press('[data-sprite="lyra"]');
    const request = http.expectOne(TRAINER_URL);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ trainerSprite: 'lyra' });
    request.flush({ ...ASH, trainerSprite: 'lyra' });
    await vi.waitFor(() =>
      expect(button('[data-sprite="lyra"]').getAttribute('aria-pressed')).toBe('true'),
    );
    await fixture.whenStable();
    expect(card().querySelector('img[alt="Lyra"]')).not.toBeNull();

    await press('[data-card-style="ocean"]');
    http.expectOne(TRAINER_URL).flush({ ...ASH, trainerSprite: 'lyra', cardStyle: 'ocean' });
    await vi.waitFor(() => expect(card().getAttribute('data-style')).toBe('ocean'));
  });

  it('keeps the old look when it cannot be saved', async () => {
    const { fixture, element, card, press, http } = await setup();

    await press('[data-card-style="ocean"]');
    http.expectOne(TRAINER_URL).flush('boom', { status: 500, statusText: 'Error' });

    await vi.waitFor(() =>
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not save'),
    );
    expect(card().getAttribute('data-style')).toBe('classic');
  });

  it('does not sell anything until there is a shop', async () => {
    const { button } = await setup();

    expect(button('[data-card-style="gold"]').disabled).toBe(true);
    expect(button('[data-card-style="gold"]').textContent).toContain('₽5,000');
  });
});
