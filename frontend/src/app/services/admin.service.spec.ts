import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Observable } from 'rxjs';
import { AdminBatch } from '../models/admin.model';
import { ADMIN_URL, AdminService, TESTER_URL } from './admin.service';

describe('AdminService', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return { service: TestBed.inject(AdminService), http: TestBed.inject(HttpTestingController) };
  }

  it('asks whether this session confirmed the password, and confirms it', async () => {
    const { service, http } = setup();

    const status = firstValueFrom(service.confirmation());
    const statusRequest = http.expectOne(`${ADMIN_URL}/confirm`);
    expect(statusRequest.request.method).toBe('GET');
    statusRequest.flush({ expiresAt: null });
    expect(await status).toEqual({ expiresAt: null });

    const confirm = firstValueFrom(service.confirm('Pikachu-1234'));
    const confirmRequest = http.expectOne(`${ADMIN_URL}/confirm`);
    expect(confirmRequest.request.method).toBe('POST');
    expect(confirmRequest.request.body).toEqual({ password: 'Pikachu-1234' });
    confirmRequest.flush({ expiresAt: '2026-12-07T10:15:00Z' });
    expect(await confirm).toEqual({ expiresAt: '2026-12-07T10:15:00Z' });
    http.verify();
  });

  it('lists the users a page at a time and changes their role', async () => {
    const { service, http } = setup();

    const page = firstValueFrom(service.users('ash', 20));
    const list = http.expectOne((request) => request.url === `${ADMIN_URL}/users`);
    expect(list.request.params.toString()).toBe('query=ash&offset=20&limit=20');
    list.flush({ users: [], total: 0 });
    expect(await page).toEqual({ users: [], total: 0 });

    const change = firstValueFrom(service.changeRole(3, 'TESTER'));
    const put = http.expectOne(`${ADMIN_URL}/users/3/role`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ role: 'TESTER' });
    put.flush(null, { status: 204, statusText: 'No Content' });
    await change;
    http.verify();
  });

  it('sends each change of the resources to its route', async () => {
    const { service, http } = setup();
    const calls = [
      [
        service.sendBatch(3, {
          operation: 'give',
          resources: [{ itemId: 'master-ball', quantity: 200 }],
        }),
        'POST',
        `${ADMIN_URL}/users/3/batch`,
      ],
      [service.ownedObjects(3), 'GET', `${ADMIN_URL}/users/3/items`],
      [service.sentBatches(), 'GET', `${ADMIN_URL}/batches`],
      [service.reset(3), 'POST', `${ADMIN_URL}/users/3/reset`],
      [service.setAlwaysShiny(true), 'PUT', `${ADMIN_URL}/me/always-shiny`],
      [service.unlockAll(), 'POST', `${ADMIN_URL}/me/unlock-all`],
      [service.lockAll(), 'POST', `${ADMIN_URL}/me/lock-all`],
    ] as const;

    const bodies: unknown[] = [];
    for (const [call, method, url] of calls) {
      const answer = firstValueFrom(call as Observable<unknown>);
      const request = http.expectOne(url);
      expect(request.request.method).toBe(method);
      bodies.push(request.request.body);
      request.flush(null);
      await answer;
    }
    expect(bodies).toMatchSnapshot();
    http.verify();
  });

  it('gives a Pokémon line with no level the level the batch shows, respecting the one given', async () => {
    const { service, http } = setup();

    const give = firstValueFrom(
      service.sendBatch(3, {
        operation: 'give',
        resources: [
          { pokemonId: 25, quantity: 2 },
          { pokemonId: 25, quantity: 1, level: 5 },
          { pokemonId: 4, quantity: 1, level: 12 },
          { pokemonId: 7, quantity: 1, level: null },
          { itemId: 'master-ball', quantity: 3 },
          { currency: 'pokedollars', quantity: 500 },
        ],
      }),
    );
    const request = http.expectOne(`${ADMIN_URL}/users/3/batch`);
    expect(request.request.body).toEqual({
      operation: 'give',
      resources: [
        // The line with no level joins the one already at the level it is shown with
        { pokemonId: 25, quantity: 3, level: 5 },
        { pokemonId: 4, quantity: 1, level: 12 },
        { pokemonId: 7, quantity: 1, level: 5 },
        { itemId: 'master-ball', quantity: 3 },
        { currency: 'pokedollars', quantity: 500 },
      ],
    });
    expect(request.request.body).toMatchSnapshot();
    request.flush(null);
    await give;
    http.verify();
  });

  it('sends a batch that takes Pokémon away just as it is, with no level added', async () => {
    const { service, http } = setup();
    const batch: AdminBatch = {
      operation: 'remove',
      resources: [
        { pokemonId: 25, quantity: 2 },
        { pokemonId: 4, quantity: 1, level: 12 },
      ],
    };

    const take = firstValueFrom(service.sendBatch(3, batch));
    const request = http.expectOne(`${ADMIN_URL}/users/3/batch`);
    expect(request.request.body).toEqual(batch);
    request.flush(null);
    await take;
    http.verify();
  });

  it('saves the sets and the starting batch with the level their Pokémon lines show', async () => {
    const { service, http } = setup();
    const resources = [
      { pokemonId: 25, quantity: 1 },
      { pokemonId: 4, quantity: 2, level: 12 },
      { itemId: 'poke-ball', quantity: 10 },
    ];
    const leveled = [
      { pokemonId: 25, quantity: 1, level: 5 },
      { pokemonId: 4, quantity: 2, level: 12 },
      { itemId: 'poke-ball', quantity: 10 },
    ];
    const draft = { name: 'Starters', icon: 'sprites:sprites/items/poke-ball.png', resources };
    const calls = [
      [service.createSet(draft), 'POST', 'sets', { ...draft, resources: leveled }],
      [service.updateSet(4, draft), 'PUT', 'sets/4', { ...draft, resources: leveled }],
      [service.saveStartingBatch({ resources }), 'PUT', 'starting-batch', { resources: leveled }],
    ] as const;

    for (const [call, method, path, body] of calls) {
      const answer = firstValueFrom(call as Observable<unknown>);
      const request = http.expectOne(`${ADMIN_URL}/${path}`);
      expect(request.request.method).toBe(method);
      expect(request.request.body).toEqual(body);
      request.flush({});
      await answer;
    }
    http.verify();
  });

  it('pages the history from where the last page ended', async () => {
    const { service, http } = setup();

    const first = firstValueFrom(service.history({ admin: 'oak', target: '' }));
    const firstRequest = http.expectOne((request) => request.url === `${ADMIN_URL}/history`);
    expect(firstRequest.request.params.toString()).toBe('admin=oak&target=&limit=20');
    firstRequest.flush({ entries: [], nextBefore: 41 });
    expect(await first).toEqual({ entries: [], nextBefore: 41 });

    const next = firstValueFrom(service.history({ admin: '', target: 'ash' }, 41));
    const nextRequest = http.expectOne((request) => request.url === `${ADMIN_URL}/history`);
    expect(nextRequest.request.params.toString()).toBe('admin=&target=ash&limit=20&before=41');
    nextRequest.flush({ entries: [], nextBefore: null });
    await next;
    http.verify();
  });
  it('lists and applies the sets of a tester', async () => {
    const { service, http } = setup();
    const calls = [
      [service.testerSets(), 'GET', 'sets', null],
      [service.applyTesterSet(4), 'POST', 'sets/4/apply', {}],
    ] as const;

    for (const [call, method, path, body] of calls) {
      const answer = firstValueFrom(call as Observable<unknown>);
      const request = http.expectOne(`${TESTER_URL}/${path}`);
      expect(request.request.method).toBe(method);
      expect(request.request.body).toEqual(body);
      request.flush({});
      await answer;
    }
    http.verify();
  });

  it('keeps the saved batches and the starting batch', async () => {
    const { service, http } = setup();
    const draft = { name: 'Balls', icon: 'sprites:sprites/items/poke-ball.png', resources: [] };
    const calls = [
      [service.sets(), 'GET', 'sets', null],
      [service.createSet(draft), 'POST', 'sets', draft],
      [service.updateSet(4, draft), 'PUT', 'sets/4', draft],
      [service.deleteSet(4), 'DELETE', 'sets/4', null],
      [service.applySet(4), 'POST', 'sets/4/apply', {}],
      [service.startingBatch(), 'GET', 'starting-batch', null],
      [service.saveStartingBatch({ resources: [] }), 'PUT', 'starting-batch', { resources: [] }],
    ] as const;

    for (const [call, method, path, body] of calls) {
      const answer = firstValueFrom(call as Observable<unknown>);
      const request = http.expectOne(`${ADMIN_URL}/${path}`);
      expect(request.request.method).toBe(method);
      expect(request.request.body).toEqual(body);
      request.flush({});
      await answer;
    }
    http.verify();
  });
});
