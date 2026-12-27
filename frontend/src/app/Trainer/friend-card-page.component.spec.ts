import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { FriendCard } from '../models/friend.model';
import { FRIENDS_URL } from '../services/friend.service';
import { POKEMON_LIST_URL } from '../services/pokemon.service';
import { BROCK_CARD, settleFriends } from '../testing/friends';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { storeSession } from '../testing/session';
import { FriendCardPageComponent } from './friend-card-page.component';

describe('FriendCardPageComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup() {
    storeSession();
    const query = new BehaviorSubject(convertToParamMap({}));
    const params = new BehaviorSubject(convertToParamMap({ id: '2' }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { paramMap: params, queryParamMap: query } },
      ],
    });
    const fixture = TestBed.createComponent(FriendCardPageComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    const find = (selector: string) => element.querySelector<HTMLElement>(selector);
    const settle = async () => {
      await settleFriends();
      TestBed.tick();
      await settleFriends();
    };
    const answer = async (card: FriendCard) => {
      http.expectOne(`${FRIENDS_URL}/${card.id}/card`).flush(card);
      await settle();
      http
        .match(POKEMON_LIST_URL)
        .forEach((request) =>
          request.flush(pokemonListResponse('bulbasaur', 'ivysaur', 'venusaur')),
        );
      await settle();
    };
    return { find, element, http, params, query, settle, answer };
  }

  it('shows the card of the friend in their design, with nothing to change', async () => {
    const { element, find, answer } = await setup();
    expect(find('[role="status"]')!.textContent!.trim()).toBe('Loading the card…');
    await answer(BROCK_CARD);

    expect(find('app-journal-card')!.textContent).toContain('I am Brock!');
    expect(
      [...element.querySelectorAll('[data-testid="team"] li')].map((pokemon) =>
        pokemon.textContent!.trim(),
      ),
    ).toEqual(['Venusaur', 'Bulbasaur']);
    expect(find('[data-card]')!.textContent).not.toContain('₽');
    expect(find('[data-card] button')).toBeNull();
    expect(find('[data-card] a')).toBeNull();
    expect(find('[data-see-rewards]')).toBeNull();
    expect(find('[data-testid="change-design"]')).toBeNull();
    expect(snapshotHtml(find('[data-card]')!)).toMatchSnapshot();
  });

  it('wears the first design and character for who never chose, and has nothing to catch', async () => {
    const { find, answer } = await setup();
    await answer({ ...BROCK_CARD, trainerSprite: null, cardStyle: null, caught: 0, team: [] });

    expect(find('app-classic-card img')!.getAttribute('alt')).toBe('Red');
    expect(find('[data-testid="team-empty"]')!.textContent!.trim()).toBe(
      'They have not caught any Pokémon yet.',
    );
    expect(find('[data-card] a')).toBeNull();
  });

  it('goes from the card of a friend to the one of another', async () => {
    const { find, params, settle, answer } = await setup();
    await answer(BROCK_CARD);
    params.next(convertToParamMap({ id: '3' }));
    await settle();
    await answer({ ...BROCK_CARD, id: 3, username: 'Dawn' });
    expect(find('[data-card]')!.textContent).toContain('I am Dawn!');
  });

  it('says it only shows the cards of friends', async () => {
    const { find, http, settle } = await setup();
    http
      .expectOne(`${FRIENDS_URL}/2/card`)
      .flush({ error: 'friend not found' }, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(find('[data-testid="card-missing"]')!.textContent).toContain(
      'You can only see the card of your friends.',
    );
  });

  it('tries again when it could not be loaded', async () => {
    const { find, http, settle, answer } = await setup();
    http
      .expectOne(`${FRIENDS_URL}/2/card`)
      .flush('boom', { status: 500, statusText: 'Server Error' });
    await settle();
    find('[data-testid="card-failed"] button')!.click();
    TestBed.tick();
    await answer(BROCK_CARD);
    expect(find('[data-card]')).not.toBeNull();
  });

  it('changes between the medals of the two leagues, each with its Hall of Fame', async () => {
    const { element, find, query, settle, answer } = await setup();
    await answer({
      ...BROCK_CARD,
      cardStyle: null,
      medals: [1, 2, 3],
      hallOfFame: { firstAt: '2026-11-05T10:00:00Z', times: 1 },
      hardMedals: [1],
      hardHallOfFame: undefined,
    });
    const won = () => element.querySelectorAll('[data-card] li.won').length;
    expect(won()).toBe(3);
    expect(find('[data-card]')!.textContent).toContain('11/05/2026');
    query.next(convertToParamMap({ difficulty: 'hard' }));
    await settle();
    expect(won()).toBe(1);
    expect(find('[data-card]')!.textContent).not.toContain('11/05/2026');
    expect(find('[data-hard]')!.getAttribute('aria-pressed')).toBe('true');
  });
});
