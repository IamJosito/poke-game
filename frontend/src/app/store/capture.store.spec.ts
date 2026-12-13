import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Capture, PokemonCopy } from '../models/capture.model';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { GUEST_WALLET_URL } from '../services/wallet.service';
import { GUEST_PROGRESS_KEY } from '../services/guest-progress.service';
import { SessionStorageService } from '../services/session-storage.service';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { CaptureStore } from './capture.store';

describe('CaptureStore', () => {
  afterEach(() => localStorage.clear());

  function setup(platform = 'browser', loggedIn = true) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: platform },
      ],
    });
    const store = TestBed.inject(CaptureStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();

    const settle = () => TestBed.inject(ApplicationRef).whenStable();
    const state = () => ({
      capturedIds: [...store.capturedIds()],
      counts: Object.fromEntries(store.capturedCounts()),
      savingIds: store.savingIds(),
      loadError: store.loadError(),
      saveError: store.saveError(),
      releasingIds: store.releasingIds(),
      releaseError: store.releaseError(),
      moveError: store.moveError(),
      pendingMoves: store.pendingMoves(),
    });

    const session = TestBed.inject(SessionStorageService);

    return { store, http, settle, state, session };
  }

  /** One copy of each, as the API lists them */
  const owned = (...ids: number[]) => ({
    captures: ids.map((pokemonId) => ({ pokemonId, quantity: 1 })),
  });

  async function setupLoaded(list: { captures: Capture[] } = owned()) {
    const context = setup();
    const request = context.http.expectOne(CAPTURES_URL);
    expect(request.request.headers.get('Authorization')).toBe('Bearer ash-token');
    request.flush(list);
    await context.settle();
    return context;
  }

  it('captures a pokemon once the API has saved it', async () => {
    const { store, http, state } = await setupLoaded(owned(1));

    const capture = store.capture(25);
    store.capture(25);
    const another = store.capture(1);
    expect(state()).toMatchSnapshot('saving');

    const request = http.expectOne(`${CAPTURES_URL}/25`);
    expect(request.request.method).toBe('PUT');
    request.flush({ pokemonId: 25, quantity: 1 }, { status: 201, statusText: 'Created' });
    await capture;
    http.expectOne(`${CAPTURES_URL}/1`).flush({ pokemonId: 1, quantity: 2 });
    await another;

    expect(state()).toMatchSnapshot('saved');
    http.verify();
  });

  it('keeps several copies of a pokemon and releases them one at a time', async () => {
    const { store, http, state } = await setupLoaded({
      captures: [{ pokemonId: 25, quantity: 2 }],
    });

    const capture = store.capture(25);
    http.expectOne(`${CAPTURES_URL}/25`).flush({ pokemonId: 25, quantity: 3 });
    expect(await capture).toBe(true);
    expect(state()).toMatchSnapshot('three copies');

    const release = store.release(25);
    http.expectOne(`${CAPTURES_URL}/25`).flush({ pokemonId: 25, quantity: 2 });
    await release;
    expect(state()).toMatchSnapshot('two copies');
    http.verify();
  });

  it('does not ask for a second copy of a legendary Pokémon', async () => {
    const { store, http, state } = await setupLoaded(owned(150));

    expect(await store.capture(150)).toBe(false);
    http.expectNone(`${CAPTURES_URL}/150`);

    const capture = store.capture(151);
    http.expectOne(`${CAPTURES_URL}/151`).flush({ pokemonId: 151, quantity: 1 });
    expect(await capture).toBe(true);
    expect(state()).toMatchSnapshot();
  });

  it('keeps the pokemon uncaptured when saving fails', async () => {
    const { store, http, state } = await setupLoaded();

    const capture = store.capture(25);
    http.expectOne(`${CAPTURES_URL}/25`).flush('boom', { status: 500, statusText: 'Error' });
    await capture;

    expect(state()).toMatchSnapshot();
    http.verify();
  });

  it('releases a pokemon once the API has deleted it, and can capture it again', async () => {
    const { store, http, state } = await setupLoaded(owned(1, 25));

    const release = store.release(25);
    store.release(25);
    store.release(4);
    expect(state()).toMatchSnapshot('releasing');

    const request = http.expectOne(`${CAPTURES_URL}/25`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ pokemonId: 25, quantity: 0 });
    await release;
    expect(state()).toMatchSnapshot('released');

    const capture = store.capture(25);
    http.expectOne(`${CAPTURES_URL}/25`).flush({ pokemonId: 25, quantity: 1 });
    await capture;
    expect([...store.capturedIds()]).toEqual([1, 25]);
    http.verify();
  });

  it('keeps the pokemon captured when releasing fails', async () => {
    const { store, http, state } = await setupLoaded(owned(25));

    const release = store.release(25);
    http.expectOne(`${CAPTURES_URL}/25`).flush('boom', { status: 500, statusText: 'Error' });
    await release;

    expect(state()).toMatchSnapshot();
    http.verify();
  });

  it('ignores a release that finishes after the session changed', async () => {
    const { store, http, settle, session } = await setupLoaded(owned(25));

    const release = store.release(25);
    session.clear();
    await settle();
    http.expectOne(`${CAPTURES_URL}/25`).flush({ pokemonId: 25, quantity: 0 });
    await release;

    expect(store.confirmedCounts()).toEqual({});
  });

  it('exposes a load error and recovers on reload', async () => {
    const { store, http, settle, state } = setup();
    http.expectOne(CAPTURES_URL).flush('boom', { status: 500, statusText: 'Error' });
    await settle();
    expect(state()).toMatchSnapshot();

    store.reload();
    TestBed.tick();
    http.expectOne(CAPTURES_URL).flush(owned(4));
    await settle();

    expect(store.loadError()).toBeNull();
    expect([...store.capturedIds()]).toEqual([4]);
    http.verify();
  });

  it('does not request captures on the server', () => {
    const { http } = setup('server');

    http.expectNone(CAPTURES_URL);
  });

  it('does not request or save captures without a session', async () => {
    const { store, http } = setup('browser', false);

    await store.capture(25);
    await store.release(25);

    http.expectNone(CAPTURES_URL);
    http.expectNone(`${CAPTURES_URL}/25`);
  });

  it('loads the captures of each new session and forgets the previous ones', async () => {
    const { store, http, settle, session, state } = await setupLoaded(owned(1));
    const capture = store.capture(25);
    http.expectOne(`${CAPTURES_URL}/25`).flush({ pokemonId: 25, quantity: 1 });
    await capture;

    session.clear();
    await settle();
    expect(state()).toMatchSnapshot('logged out');

    session.save({ token: 'misty-token', user: { id: 2, username: 'misty' } });
    TestBed.tick();
    const request = http.expectOne(CAPTURES_URL);
    expect(request.request.headers.get('Authorization')).toBe('Bearer misty-token');
    request.flush(owned(120));
    await settle();

    expect(state()).toMatchSnapshot('new session');
    http.verify();
  });

  it('ignores a save that finishes after the session changed', async () => {
    const { store, http, settle, session } = await setupLoaded();

    const capture = store.capture(25);
    session.clear();
    await settle();
    http.expectOne(`${CAPTURES_URL}/25`).flush({ pokemonId: 25, quantity: 1 });
    await capture;

    expect(store.confirmedCounts()).toEqual({});
  });

  describe('copies', () => {
    const copy = (id: number, pokemonId: number, slot: number) => ({
      id,
      pokemonId,
      capturedAt: '2026-01-02T03:04:05Z',
      box: 1,
      slot,
      protected: false,
    });
    const twoPikachu = { copies: [copy(1, 1, 0), copy(2, 25, 1), copy(3, 25, 2)], boxSize: 30 };

    async function setupWithCopies() {
      const context = await setupLoaded({
        captures: [
          { pokemonId: 1, quantity: 1 },
          { pokemonId: 25, quantity: 2 },
        ],
      });
      context.store.loadCopies();
      TestBed.tick();
      const request = context.http.expectOne(COPIES_URL);
      expect(request.request.headers.get('Authorization')).toBe('Bearer ash-token');
      request.flush(twoPikachu);
      await context.settle();
      return context;
    }

    it('does not request the copies until a screen asks for them', async () => {
      const { store, http } = await setupLoaded(owned(1));

      expect(store.copies()).toEqual([]);
      http.expectNone(COPIES_URL);
    });

    it('lists every copy with its slot', async () => {
      const { store, http } = await setupWithCopies();

      expect({ copies: store.copies(), boxSize: store.boxSize() }).toMatchSnapshot();
      http.verify();
    });

    it('releases one copy and loads the copies again', async () => {
      const { store, http, settle, state } = await setupWithCopies();

      const release = store.releaseCopy(store.copies()[2]);
      store.releaseCopy(store.copies()[2]);
      expect(store.releasingCopyIds()).toEqual([3]);
      const request = http.expectOne(`${COPIES_URL}/3`);
      expect(request.request.method).toBe('DELETE');
      request.flush({ pokemonId: 25, quantity: 1 });
      await release;
      TestBed.tick();
      http.expectOne(COPIES_URL).flush({ copies: twoPikachu.copies.slice(0, 2), boxSize: 30 });
      await settle();

      expect(state()).toMatchSnapshot();
      expect(store.copies().map(({ id }) => id)).toEqual([1, 2]);
      http.verify();
    });

    it('keeps the copy when releasing it fails', async () => {
      const { store, http, state } = await setupWithCopies();

      const release = store.releaseCopy(store.copies()[1]);
      http.expectOne(`${COPIES_URL}/2`).flush('boom', { status: 500, statusText: 'Error' });
      await release;

      expect(state()).toMatchSnapshot();
      expect(store.copies()).toHaveLength(3);
      http.verify();
    });

    it('protects a copy right away and keeps what the API answers', async () => {
      const { store, http, settle } = await setupWithCopies();
      const answer = {
        ...twoPikachu,
        copies: twoPikachu.copies.map((each) => ({ ...each, protected: each.id === 2 })),
      };

      const protect = store.protectCopy(store.copies()[1], true);
      expect(store.copies()[1].protected).toBe(true);
      const request = await vi.waitFor(() => http.expectOne(`${COPIES_URL}/2/protected`));
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({ protected: true });
      request.flush(answer);
      await protect;
      await settle();

      expect(store.copies().map((each) => each.protected)).toEqual([false, true, false]);
      http.verify();
    });

    it('does not release a protected copy, and says so when the API refuses', async () => {
      const { store, http } = await setupWithCopies();

      await store.releaseCopy({ ...store.copies()[1], protected: true });
      expect(store.releaseError()).toBe('errors.releaseProtected');
      http.expectNone(`${COPIES_URL}/2`);

      const release = store.releaseCopy(store.copies()[1]);
      http
        .expectOne(`${COPIES_URL}/2`)
        .flush({ error: 'protected' }, { status: 409, statusText: 'Conflict' });
      await release;
      expect(store.releaseError()).toBe('errors.releaseBlocked');

      const species = store.release(25);
      http
        .expectOne(`${CAPTURES_URL}/25`)
        .flush({ error: 'protected' }, { status: 409, statusText: 'Conflict' });
      await species;
      expect(store.releaseError()).toBe('errors.releaseBlocked');
      http.verify();
    });

    it('does not release nor move a copy that works in the farm', async () => {
      const { store, http, settle } = await setupWithCopies();
      store.reloadCopies();
      TestBed.tick();
      http.expectOne(COPIES_URL).flush({
        ...twoPikachu,
        copies: twoPikachu.copies.map((each, index) => ({ ...each, working: index === 0 })),
      });
      await settle();
      const [working, free] = store.copies();

      await store.releaseCopy(working);
      expect(store.releaseError()).toBe('errors.releaseBlocked');
      await store.releaseCopies([working]);
      await store.moveCopies([working, free], 1, 10);
      expect(store.moveError()).toBe('errors.moveWorking');
      await store.moveCopy(working, 2, 0);
      // Swapping would move the working one too
      await store.moveCopy(free, working.box, working.slot);
      http.verify();

      // The server knows of one that the Box does not yet
      const move = store.moveCopy(free, 2, 0);
      const request = await vi.waitFor(() => http.expectOne(`${COPIES_URL}/${free.id}/position`));
      request.flush({ error: 'working' }, { status: 409, statusText: 'Conflict' });
      await move;
      expect(store.moveError()).toBe('errors.moveWorking');
    });

    it('releases several copies at once, leaving the protected ones out', async () => {
      const { store, http, settle } = await setupWithCopies();
      const [bulbasaur, pikachu, other] = store.copies();

      const release = store.releaseCopies([bulbasaur, { ...pikachu, protected: true }, other]);
      expect(store.releasingCopyIds()).toEqual([1, 3]);
      const request = http.expectOne(`${COPIES_URL}/release`);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ copyIds: [1, 3] });
      request.flush({ copies: [pikachu], boxSize: 30 });
      await release;
      await settle();

      expect(store.copies().map(({ id }) => id)).toEqual([2]);
      expect([...store.capturedCounts()]).toEqual([[25, 1]]);
      expect(store.releasingCopyIds()).toEqual([]);

      await store.releaseCopies([{ ...pikachu, protected: true }]);
      http.verify();
    });

    it('keeps the copies when releasing several fails', async () => {
      const { store, http } = await setupWithCopies();

      const release = store.releaseCopies(store.copies());
      http
        .expectOne(`${COPIES_URL}/release`)
        .flush({ error: 'protected' }, { status: 409, statusText: 'Conflict' });
      await release;
      expect(store.releaseError()).toBe('errors.releaseBlocked');

      const again = store.releaseCopies(store.copies());
      http.expectOne(`${COPIES_URL}/release`).flush('boom', { status: 500, statusText: 'Error' });
      await again;
      expect(store.releaseError()).toBe('errors.release');
      expect(store.copies()).toHaveLength(3);
      http.verify();
    });

    it('moves several copies together right away, or none when they do not fit', async () => {
      const { store, http, settle } = await setupWithCopies();
      const [bulbasaur, pikachu] = store.copies();

      const move = store.moveCopies([bulbasaur, pikachu], 1, 29);
      expect(store.copies().map(({ id, slot }) => [id, slot])).toEqual([
        [2, 0],
        [3, 2],
        [1, 29],
      ]);
      const request = await vi.waitFor(() => http.expectOne(`${COPIES_URL}/move`));
      expect(request.request.body).toEqual({ copyIds: [1, 2], box: 1, slot: 29 });
      request.flush(twoPikachu);
      await move;
      await settle();
      expect(store.copies().map(({ id }) => id)).toEqual([1, 2, 3]);

      const full = Array.from({ length: 30 }, (_, slot) => copy(slot + 10, 25, slot));
      store.reloadCopies();
      TestBed.tick();
      http.expectOne(COPIES_URL).flush({
        copies: [...full, { ...copy(99, 4, 0), box: 2 }, { ...copy(100, 7, 1), box: 2 }],
        boxSize: 30,
      });
      await settle();
      await store.moveCopies(store.copies().slice(-2), 1, 0);
      expect(store.moveError()).toBe('errors.noRoom');
      await store.moveCopies([], 1, 0);
      http.verify();
    });

    it('does not move several copies before they are loaded', async () => {
      const { store, http } = await setupLoaded(owned(1));

      await store.moveCopies([copy(1, 1, 0)], 1, 4);
      await store.protectCopy(copy(1, 1, 0), true);

      http.verify();
    });

    it('loads the copies again after a capture or a release of a species', async () => {
      const { store, http, settle } = await setupWithCopies();

      const capture = store.capture(4);
      http.expectOne(`${CAPTURES_URL}/4`).flush({ pokemonId: 4, quantity: 1 });
      await capture;
      TestBed.tick();
      http
        .expectOne(COPIES_URL)
        .flush({ ...twoPikachu, copies: [...twoPikachu.copies, copy(4, 4, 3)] });
      await settle();
      expect(store.copies()).toHaveLength(4);

      const release = store.release(4);
      http.expectOne(`${CAPTURES_URL}/4`).flush({ pokemonId: 4, quantity: 0 });
      await release;
      TestBed.tick();
      http.expectOne(COPIES_URL).flush(twoPikachu);
      await settle();
      expect(store.copies()).toHaveLength(3);

      store.reloadCopies();
      TestBed.tick();
      http.expectOne(COPIES_URL).flush(twoPikachu);
      await settle();

      store.reload();
      TestBed.tick();
      http.expectOne(CAPTURES_URL).flush(owned(1, 25));
      http.expectOne(COPIES_URL).flush(twoPikachu);
      await settle();
      http.verify();
    });

    it('exposes a load error of the copies', async () => {
      const { store, http, settle } = await setupLoaded(owned(1));
      store.loadCopies();
      TestBed.tick();
      http.expectOne(COPIES_URL).flush('boom', { status: 500, statusText: 'Error' });
      await settle();

      expect(store.copiesError()).toBe('errors.loadCaptures');
      expect(store.copiesLoading()).toBe(false);
    });

    it('forgets that the copies were requested when the session changes', async () => {
      const { store, http, settle, session } = await setupWithCopies();

      session.clear();
      await settle();
      session.save({ token: 'misty-token', user: { id: 2, username: 'misty' } });
      TestBed.tick();
      http.expectOne(CAPTURES_URL).flush(owned());
      await settle();

      http.expectNone(COPIES_URL);
      expect(store.copies()).toEqual([]);
    });

    describe('moving a copy', () => {
      const places = (store: { copies(): PokemonCopy[] }) =>
        store.copies().map(({ id, box, slot }) => [id, box, slot]);

      /** The request leaves once the moves before it are done, so it is not there synchronously */
      const sent = (http: HttpTestingController, copyId: number) =>
        vi.waitFor(() => http.expectOne(`${COPIES_URL}/${copyId}/position`));

      it('shows the move right away and keeps what the API answers', async () => {
        const { store, http, settle, state } = await setupWithCopies();

        const move = store.moveCopy(store.copies()[0], 1, 10);
        expect(places(store)).toEqual([
          [2, 1, 1],
          [3, 1, 2],
          [1, 1, 10],
        ]);
        expect(store.pendingMoves()).toBe(1);
        const request = await sent(http, 1);
        expect(request.request.method).toBe('PUT');
        expect(request.request.body).toEqual({ box: 1, slot: 10 });
        request.flush({ copies: [copy(2, 25, 1), copy(3, 25, 2), copy(1, 1, 10)], boxSize: 30 });
        await move;
        await settle();

        expect(state()).toMatchSnapshot();
        http.verify();
      });

      it('swaps the two copies when the slot is taken, also between boxes', async () => {
        const { store, http } = await setupWithCopies();

        store.moveCopy(store.copies()[0], 1, 2);
        expect(places(store)).toEqual([
          [3, 1, 0],
          [2, 1, 1],
          [1, 1, 2],
        ]);
        await sent(http, 1);

        store.moveCopy(store.copies()[1], 2, 5);
        expect(places(store)).toEqual([
          [3, 1, 0],
          [1, 1, 2],
          [2, 2, 5],
        ]);
      });

      it('sends the moves one after another and only keeps the last answer', async () => {
        const { store, http, settle } = await setupWithCopies();

        const first = store.moveCopy(store.copies()[0], 1, 10);
        const second = store.moveCopy(store.copies()[0], 1, 11);
        (await sent(http, 1)).flush({ copies: [], boxSize: 30 });
        await first;
        // The answer of the first move would undo the second one, which is still on its way
        expect(store.copies()).toHaveLength(3);
        (await sent(http, 2)).flush(twoPikachu);
        await second;
        await settle();

        expect(store.copies()).toEqual(twoPikachu.copies);
        expect(store.pendingMoves()).toBe(0);
      });

      it('goes back to what the API says when the move fails', async () => {
        const { store, http, settle, state } = await setupWithCopies();

        const move = store.moveCopy(store.copies()[0], 1, 10);
        (await sent(http, 1)).flush('boom', { status: 500, statusText: 'Error' });
        await move;
        TestBed.tick();
        http.expectOne(COPIES_URL).flush(twoPikachu);
        await settle();

        expect(state()).toMatchSnapshot();
        expect(store.copies()).toEqual(twoPikachu.copies);
        http.verify();
      });

      it('sorts one box or every box and keeps what the API answers', async () => {
        const { store, http, settle, state } = await setupWithCopies();
        const sorted = { copies: [copy(1, 1, 0), copy(2, 25, 1), copy(3, 25, 2)], boxSize: 30 };
        const sortSent = () => vi.waitFor(() => http.expectOne(`${COPIES_URL}/sort`));

        const sortBox = store.sortCopies(1);
        expect(store.pendingMoves()).toBe(1);
        const box = await sortSent();
        expect(box.request.method).toBe('POST');
        expect(box.request.body).toEqual({ box: 1 });
        box.flush(sorted);
        await sortBox;

        const sortAll = store.sortCopies(null);
        const all = await sortSent();
        expect(all.request.body).toEqual({});
        all.flush({ ...sorted, copies: sorted.copies.slice(0, 2) });
        await sortAll;
        await settle();

        expect(state()).toMatchSnapshot();
        expect(store.copies()).toHaveLength(2);
        http.verify();
      });

      it('goes back to what the API says when sorting fails', async () => {
        const { store, http, settle } = await setupWithCopies();

        const sort = store.sortCopies(1);
        (await vi.waitFor(() => http.expectOne(`${COPIES_URL}/sort`))).flush('boom', {
          status: 500,
          statusText: 'Error',
        });
        await sort;
        TestBed.tick();
        http.expectOne(COPIES_URL).flush(twoPikachu);
        await settle();

        expect(store.moveError()).toBe('errors.sort');
        expect(store.copies()).toEqual(twoPikachu.copies);
        http.verify();
      });

      it('does not sort before the copies are loaded', async () => {
        const { store, http } = await setupLoaded(owned(1));

        await store.sortCopies(null);

        http.verify();
      });

      it('does not sort without a session', async () => {
        const { store, http } = setup('browser', false);

        await store.sortCopies(null);

        http.verify();
      });

      it('does nothing for a copy that is already there or unknown', async () => {
        const { store, http } = await setupWithCopies();

        await store.moveCopy(store.copies()[0], 1, 0);
        await store.moveCopy(copy(99, 1, 3), 1, 4);

        http.verify();
      });

      it('does not move copies without a session', async () => {
        const { store, http } = setup('browser', false);

        await store.moveCopy(copy(1, 1, 0), 1, 4);

        http.verify();
      });
    });

    it('does not release copies without a session', async () => {
      const { store, http } = setup('browser', false);

      await store.releaseCopy({
        id: 1,
        pokemonId: 25,
        capturedAt: '',
        box: 1,
        slot: 0,
        protected: false,
      });

      http.expectNone(`${COPIES_URL}/1`);
    });
  });

  describe('without an account', () => {
    const places = (store: {
      copies(): { id: number; pokemonId: number; box: number; slot: number }[];
    }) => store.copies().map(({ id, pokemonId, box, slot }) => ({ id, pokemonId, box, slot }));

    it('keeps every capture as a copy in the Boxes of this browser, with the wallet paid by the server but no capture sent to it', async () => {
      const { store, http, state } = setup('browser', false);

      expect(await store.capture(25)).toBe(true);
      expect(await store.capture(25)).toBe(true);
      expect(await store.capture(150)).toBe(true);
      // Legendary Pokémon are kept once
      expect(await store.capture(150)).toBe(false);

      expect(state()).toMatchSnapshot('captured');
      expect(places(store)).toMatchSnapshot('copies');
      expect(localStorage.getItem(GUEST_PROGRESS_KEY)).toContain('"pokemonId":150');
      // One after the other, each with the wallet the last one signed
      const paid = [];
      for (const token of ['first', 'second', 'third']) {
        const [pay] = http.match(`${GUEST_WALLET_URL}/captures`);
        paid.push(pay.request.body);
        pay.flush({
          earned: { pokedollars: 300, shinyTokens: 0, firstCaptureBonus: 0 },
          wallet: { pokedollars: 300, shinyTokens: 0 },
          token,
        });
        await settle();
      }
      expect(paid).toEqual([
        { pokemonId: 25, shiny: false },
        { pokemonId: 25, shiny: false, token: 'first' },
        { pokemonId: 150, shiny: false, token: 'second' },
      ]);
      http.verify();
    });

    it('releases the copy captured last, or the one it is told to', async () => {
      const { store, http } = setup('browser', false);
      await store.capture(25);
      await store.capture(25);
      await store.capture(4);

      await store.release(25);
      expect(places(store).map(({ id }) => id)).toEqual([1, 3]);
      await store.release(7);
      expect(places(store)).toHaveLength(2);

      await store.releaseCopy(store.copies()[0]);
      expect(places(store).map(({ id }) => id)).toEqual([3]);
      expect([...store.capturedIds()]).toEqual([4]);
      // What each capture pays is not what these tests look at
      http.match(`${GUEST_WALLET_URL}/captures`);
      http.verify();
    });

    it('protects, releases and moves several copies in the browser', async () => {
      const { store, http } = setup('browser', false);
      await store.capture(25);
      await store.capture(25);
      await store.capture(4);

      await store.protectCopy(store.copies()[0], true);
      await store.release(25);
      expect(places(store).map(({ id }) => id)).toEqual([1, 3]);
      await store.release(25);
      expect(store.releaseError()).toBe('errors.releaseProtected');

      await store.moveCopies(store.copies(), 1, 10);
      expect(places(store)).toMatchSnapshot('moved together');
      await store.releaseCopies(store.copies());
      expect(places(store).map(({ id }) => id)).toEqual([1]);
      expect(store.copies()[0].protected).toBe(true);
      // What each capture pays is not what these tests look at
      http.match(`${GUEST_WALLET_URL}/captures`);
      http.verify();
    });

    it('moves and sorts the copies in the browser', async () => {
      const { store, http } = setup('browser', false);
      await store.capture(25);
      await store.capture(4);
      await store.capture(1);
      store.loadCopies();

      await store.moveCopy(store.copies()[0], 1, 7);
      expect(places(store)).toMatchSnapshot('moved');
      await store.sortCopies(null);
      expect(places(store)).toMatchSnapshot('sorted');
      expect(store.boxSize()).toBe(30);
      expect(store.copiesLoading()).toBe(false);
      // What each capture pays is not what these tests look at
      http.match(`${GUEST_WALLET_URL}/captures`);
      http.verify();
    });

    it('does nothing to sort without copies', async () => {
      const { store } = setup('browser', false);

      await store.sortCopies(null);

      expect(store.copies()).toEqual([]);
    });

    it('remembers its captures after a reload', async () => {
      const first = setup('browser', false);
      await first.store.capture(25);
      TestBed.resetTestingModule();

      const second = setup('browser', false);

      expect([...second.store.capturedIds()]).toEqual([25]);
    });
  });
});
