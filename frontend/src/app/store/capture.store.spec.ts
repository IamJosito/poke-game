import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Capture, PokemonCopy } from '../models/capture.model';
import { CAPTURES_URL, COPIES_URL, ENCOUNTERS_URL } from '../services/capture.service';
import { GUEST_PROGRESS_KEY, GuestProgressService } from '../services/guest-progress.service';
import { ToastService } from '../shared/Toast/toast.service';
import { SessionStorageService } from '../services/session-storage.service';
import { TeamService } from '../services/team.service';
import { captureResultOf, copyOf, encounterOf } from '../testing/captures';
import { ASH_SESSION, storeSession } from '../testing/session';
import { CaptureStore } from './capture.store';
import { ReputationStore } from './reputation.store';

/** What the server answers to the catch of a visitor, who is paid nothing */
const GUEST_CATCH = (copy: PokemonCopy) => ({
  saved: true,
  copy,
  quantity: null,
  heldItem: null,
});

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

  describe('copies', () => {
    const copy = (id: number, pokemonId: number, slot: number) => copyOf({ id, pokemonId, slot });
    const twoPikachu = {
      copies: [copy(1, 1, 0), copy(2, 25, 1), copy(3, 25, 2)],
      boxSize: 30,
      boxes: 40,
    };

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
      http
        .expectOne(COPIES_URL)
        .flush({ copies: twoPikachu.copies.slice(0, 2), boxSize: 30, boxes: 40 });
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
      http.verify();
    });

    it('knows when an account would be left with none, and says so when the API refuses', async () => {
      const { store, http } = await setupWithCopies();
      const all = store.copies();
      expect(store.leavesNone(all)).toBe(true);
      expect(store.leavesNone(all.slice(1))).toBe(false);
      expect(store.leavesNone([])).toBe(false);

      const release = store.releaseCopies(all);
      http
        .expectOne(`${COPIES_URL}/release`)
        .flush({ code: 'LAST_POKEMON' }, { status: 409, statusText: 'Conflict' });
      await release;
      expect(store.releaseError()).toBe('errors.releaseLast');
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
      await store.moveCopy(free, working.box!, working.slot!);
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
      request.flush({ copies: [pikachu], boxSize: 30, boxes: 40 });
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
        boxes: 40,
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
        request.flush({
          copies: [copy(2, 25, 1), copy(3, 25, 2), copy(1, 1, 10)],
          boxSize: 30,
          boxes: 40,
        });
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
        (await sent(http, 1)).flush({ copies: [], boxSize: 30, boxes: 40 });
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
        const sorted = {
          copies: [copy(1, 1, 0), copy(2, 25, 1), copy(3, 25, 2)],
          boxSize: 30,
          boxes: 40,
        };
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

      await store.releaseCopy(copyOf({ capturedAt: '' }));

      http.expectNone(`${COPIES_URL}/1`);
    });
  });

  describe('encounters', () => {
    it('asks the server for a wild Pokémon and catches the encounter it made', async () => {
      const { store, http } = await setupLoaded();

      const asked = store.encounter();
      const encounter = http.expectOne(ENCOUNTERS_URL);
      expect(encounter.request.method).toBe('POST');
      expect(encounter.request.body).toEqual({});
      encounter.flush(encounterOf({ level: 7, shiny: true }));
      expect(await asked).toEqual(encounterOf({ level: 7, shiny: true }));

      const catching = store.capture('encounter-1', 1);
      const request = http.expectOne(`${CAPTURES_URL}/encounter/encounter-1`);
      expect(request.request.method).toBe('PUT');
      request.flush({
        ...captureResultOf({ copy: copyOf({ pokemonId: 1 }), quantity: 1 }),
        reputationGained: 25,
        reputation: { level: 1, points: 25, next: 100 },
      });
      expect(await catching).toBe('kept');
      expect(store.capturedCounts().get(1)).toBe(1);
      expect(TestBed.inject(ReputationStore).reputation()?.points).toBe(25);
      http.verify();
    });

    it('says a catch was paid but not kept when the Boxes are full', async () => {
      const { store, http } = await setupLoaded(owned(1));

      const catching = store.capture('encounter-1', 1);
      http.expectOne(`${CAPTURES_URL}/encounter/encounter-1`).flush(
        captureResultOf({
          saved: false,
          copy: null,
          quantity: 1,
          earned: { pokedollars: 250, shinyTokens: 2, firstCaptureBonus: 0 },
        }),
      );

      expect(await catching).toBe('notKept');
      // The capture warns with what it paid, until the warning is read
      expect(store.fullBoxes()).toEqual({ pokemonId: 1, pokedollars: 250, shinyTokens: 2 });
      store.closeFullBoxes();
      expect(store.fullBoxes()).toBeNull();
    });

    it('shows a change of the team right away and keeps what the API answers', async () => {
      const { store, http, settle } = await setupLoaded();
      store.loadCopies();
      TestBed.tick();
      const copies = [copyOf({ id: 1 }), copyOf({ id: 2, slot: 1 })];
      http.expectOne(COPIES_URL).flush({ copies, boxSize: 30, boxes: 40 });
      await settle();

      const team = [
        { ...copies[0], box: null, slot: null, teamSlot: 0 },
        copies[1],
      ] satisfies PokemonCopy[];
      const saving = store.changeCopies(
        team,
        () => TestBed.inject(TeamService).setTeam([1]),
        'errors.team',
        'errors.teamBoxesFull',
      );
      expect(store.copies()).toEqual(team);
      await settle();
      const request = http.expectOne(`${CAPTURES_URL}/team`);
      expect(request.request.body).toEqual({ copyIds: [1] });
      request.flush({ copies: team, boxSize: 30, boxes: 40 });
      expect(await saving).toBe(true);

      // A 409 means the Boxes had no room, and the copies are asked for again
      const failing = store.changeCopies(
        copies,
        () => TestBed.inject(TeamService).setTeam([]),
        'errors.team',
        'errors.teamBoxesFull',
      );
      await settle();
      http.expectOne(`${CAPTURES_URL}/team`).flush('full', { status: 409, statusText: 'Conflict' });
      expect(await failing).toBe(false);
      expect(store.moveError()).toBe('errors.teamBoxesFull');
      TestBed.tick();
      http.expectOne(COPIES_URL).flush({ copies: team, boxSize: 30, boxes: 40 });

      store.refuseChange('errors.teamWorking');
      expect(store.moveError()).toBe('errors.teamWorking');
      http.verify();
    });

    it('says the encounter is gone when the server no longer has it', async () => {
      const { store, http } = await setupLoaded();

      const catching = store.capture('encounter-1', 1);
      http
        .expectOne(`${CAPTURES_URL}/encounter/encounter-1`)
        .flush('gone', { status: 410, statusText: 'Gone' });

      expect(await catching).toBe('gone');
      expect(store.saveError()).toBe('errors.encounterGone');
    });

    it('gives a visitor an id with their first encounter and keeps their catch here, unpaid', async () => {
      const { store, http, settle } = setup('browser', false);
      const guest = TestBed.inject(GuestProgressService);

      const asked = store.encounter();
      await settle();
      const encounter = http.expectOne(ENCOUNTERS_URL);
      expect(encounter.request.body).toEqual({});
      encounter.flush(encounterOf({ guestId: 'guest-1' }));
      await asked;
      expect(guest.guestId()).toBe('guest-1');

      const catching = store.capture('encounter-1', 1);
      const request = http.expectOne(`${CAPTURES_URL}/encounter/encounter-1`);
      expect(request.request.body).toEqual({ guestId: 'guest-1' });
      request.flush(GUEST_CATCH(copyOf({ pokemonId: 1 })));

      expect(await catching).toBe('kept');
      expect(guest.copies().map(({ pokemonId, box, slot }) => [pokemonId, box, slot])).toEqual([
        [1, 1, 0],
      ]);
      expect(store.lastEarned()).toBeNull();

      const next = store.encounter();
      await settle();
      const again = http.expectOne(ENCOUNTERS_URL);
      expect(again.request.body).toEqual({ guestId: 'guest-1' });
      again.flush(encounterOf({ guestId: 'guest-1' }));
      await next;
    });

    it('keeps nothing of a visitor who logged in while they were catching', async () => {
      const { store, http, session } = setup('browser', false);
      const guest = TestBed.inject(GuestProgressService);
      guest.setGuestId('guest-1');

      const catching = store.capture('encounter-1', 1);
      session.save(ASH_SESSION);
      guest.clearCaught();
      http
        .expectOne(`${CAPTURES_URL}/encounter/encounter-1`)
        .flush(GUEST_CATCH(copyOf({ pokemonId: 1 })));

      expect(await catching).toBe('gone');
      expect(guest.copies()).toEqual([]);
    });

    /** A visitor who already keeps one copy in this browser */
    function setupGuestWith(pokemonId: number) {
      localStorage.setItem(
        GUEST_PROGRESS_KEY,
        JSON.stringify({
          copies: [copyOf({ id: 1, pokemonId, slot: 0 })],
          trainer: {},
          guestId: 'guest-1',
        }),
      );
      return setup('browser', false);
    }

    it('does not keep a legendary Pokémon a visitor already has, and says so', async () => {
      const { store, http, settle } = setupGuestWith(150);
      const guest = TestBed.inject(GuestProgressService);

      const catching = store.capture('encounter-1', 150);
      await settle();
      const request = http.expectOne(`${CAPTURES_URL}/encounter/encounter-1`);
      expect(request.request.body).toEqual({ guestId: 'guest-1' });
      request.flush(GUEST_CATCH(copyOf({ id: 2, pokemonId: 150 })));

      expect(await catching).toBe('notKept');
      expect(guest.copies().map(({ id, pokemonId }) => [id, pokemonId])).toEqual([[1, 150]]);
      expect(
        TestBed.inject(ToastService)
          .toasts()
          .map(({ ok, message }) => ({ ok, message })),
      ).toMatchSnapshot();
      http.verify();
    });

    it('keeps another copy of a Pokémon that is not legendary for a visitor', async () => {
      const { store, http, settle } = setupGuestWith(25);
      const guest = TestBed.inject(GuestProgressService);

      const catching = store.capture('encounter-1', 25);
      await settle();
      http
        .expectOne(`${CAPTURES_URL}/encounter/encounter-1`)
        .flush(GUEST_CATCH(copyOf({ id: 2, pokemonId: 25 })));

      expect(await catching).toBe('kept');
      expect(guest.copies().map(({ id }) => id)).toEqual([1, 2]);
      expect(TestBed.inject(ToastService).toasts()).toEqual([]);
      http.verify();
    });
  });

  describe('without an account', () => {
    it('leaves the team and the nicknames to the accounts', async () => {
      const { store, http } = setup('browser', false);
      TestBed.inject(GuestProgressService).setCopies([copyOf({ id: 1 })]);
      const send = vi.fn();

      expect(await store.changeCopies([], send, 'errors.team')).toBe(false);

      expect(send).not.toHaveBeenCalled();
      expect(store.copies()).toHaveLength(1);
      http.verify();
    });

    const places = (store: {
      copies(): { id: number; pokemonId: number; box: number; slot: number }[];
    }) => store.copies().map(({ id, pokemonId, box, slot }) => ({ id, pokemonId, box, slot }));

    it('does nothing to sort without copies', async () => {
      const { store } = setup('browser', false);

      await store.sortCopies(null);

      expect(store.copies()).toEqual([]);
    });
  });
});
