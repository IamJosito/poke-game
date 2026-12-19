import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ALL_POKEMON_URL, BATTLES_URL, BattleService } from './battle.service';

describe('BattleService', () => {
  let service: BattleService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BattleService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('starts a battle and sends each turn with the version it answers', () => {
    service.start('story').subscribe();
    service.turn(7, 3, { type: 'move', move: 'scratch' }).subscribe();

    const start = http.expectOne(BATTLES_URL);
    const turn = http.expectOne(`${BATTLES_URL}/7/turn`);

    expect([start.request.body, turn.request.body]).toMatchSnapshot();
  });

  it('names every species by its number', async () => {
    const names = firstValueFrom(service.names());

    http.expectOne(ALL_POKEMON_URL).flush({
      results: [{ name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' }],
    });

    expect([...(await names)]).toMatchSnapshot();
  });
});
