import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CAPTURES_URL } from '../services/capture.service';
import { CaptureStore } from './capture.store';

describe('CaptureStore', () => {
  function setup(platform = 'browser') {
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
      savingIds: store.savingIds(),
      loadError: store.loadError(),
      saveError: store.saveError(),
    });

    return { store, http, settle, state };
  }

  async function setupLoaded(pokemonIds: number[] = []) {
    const context = setup();
    context.http.expectOne(CAPTURES_URL).flush({ pokemonIds });
    await context.settle();
    return context;
  }

  it('captures a pokemon once the API has saved it', async () => {
    const { store, http, state } = await setupLoaded([1]);

    const capture = store.capture(25);
    store.capture(25);
    store.capture(1);
    expect(state()).toMatchSnapshot('saving');

    const request = http.expectOne(`${CAPTURES_URL}/25`);
    expect(request.request.method).toBe('PUT');
    request.flush({ pokemonId: 25 }, { status: 201, statusText: 'Created' });
    await capture;

    expect(state()).toMatchSnapshot('saved');
    http.verify();
  });

  it('keeps the pokemon uncaptured when saving fails', async () => {
    const { store, http, state } = await setupLoaded();

    const capture = store.capture(25);
    http.expectOne(`${CAPTURES_URL}/25`).flush('boom', { status: 500, statusText: 'Error' });
    await capture;

    expect(state()).toMatchSnapshot();
    http.verify();
  });

  it('exposes a load error and recovers on reload', async () => {
    const { store, http, settle, state } = setup();
    http.expectOne(CAPTURES_URL).flush('boom', { status: 500, statusText: 'Error' });
    await settle();
    expect(state()).toMatchSnapshot();

    store.reload();
    TestBed.tick();
    http.expectOne(CAPTURES_URL).flush({ pokemonIds: [4] });
    await settle();

    expect(store.loadError()).toBeNull();
    expect([...store.capturedIds()]).toEqual([4]);
    http.verify();
  });

  it('does not request captures on the server', () => {
    const { http } = setup('server');

    http.expectNone(CAPTURES_URL);
  });
});
