import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ARCADE_URL } from '../services/arcade.service';
import { REPUTATION_URL } from '../services/reputation.service';
import { storeSession } from '../testing/session';
import { ENCOUNTER_MODE, EncounterMode, WildEncounter } from './wild-encounter';

describe('WildEncounter', () => {
  afterEach(() => localStorage.clear());

  function setup(mode: EncounterMode, session = true) {
    storeSession(session ? undefined : null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        WildEncounter,
        { provide: ENCOUNTER_MODE, useValue: mode },
      ],
    });
    const encounter = TestBed.inject(WildEncounter);
    return { encounter, http: TestBed.inject(HttpTestingController) };
  }

  const reset = `${REPUTATION_URL}/streak/reset`;

  it('loses the streak of the reputation when a Pokémon of the story gets away', () => {
    const { encounter, http } = setup('story');
    encounter.escape();

    http.expectOne(reset).flush(null, { status: 204, statusText: 'No Content' });
    http.expectNone(`${ARCADE_URL}/escapes`);
  });

  it('loses it too when the story is left', () => {
    const { http } = setup('story');
    const left = createEnvironmentInjector([WildEncounter], TestBed.inject(EnvironmentInjector));
    left.get(WildEncounter);
    http.expectNone(reset);
    left.destroy();

    http.expectOne(reset).flush(null, { status: 204, statusText: 'No Content' });
  });

  it('leaves the streak of the arcade to its own endpoints', () => {
    const { encounter, http } = setup('arcade');
    encounter.escape();

    http.expectOne(`${ARCADE_URL}/escapes`).flush({});
    http.expectNone(reset);
  });

  it('asks for nothing without an account', () => {
    const { encounter, http } = setup('story', false);
    encounter.escape();

    http.expectNone(reset);
  });
});
