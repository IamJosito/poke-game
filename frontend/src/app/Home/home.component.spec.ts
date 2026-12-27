import { SPECIES_COUNT } from '../catalog/species';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_URL } from '../services/auth.service';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { POKEMON_LIST_URL } from '../services/pokemon.service';
import { REPUTATION_URL, REWARDS_URL } from '../services/reputation.service';
import { ZONES_URL } from '../services/battle-zone.service';
import { MEDALS_WON } from '../services/medals';
import { battleZones } from '../testing/battle-zones';
import { capturesOf, copyOf } from '../testing/captures';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { storeSession } from '../testing/session';
import { TranslationKey } from '../i18n/translations';
import { LanguageService } from '../services/language.service';
import { AuthStore } from '../store/auth.store';
import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(HomeComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    // The list of the Pokédex is asked for as soon as the page opens
    http
      .match(POKEMON_LIST_URL)
      .forEach((request) => request.flush(pokemonListResponse('bulbasaur', 'ivysaur', 'venusaur')));
    // The page shows its content once the browser has rendered it
    fixture.detectChanges();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    // The menu and the title bar are loaded on demand: wait for them so nothing is left running
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('app-sidebar nav')).not.toBeNull();
      if (TestBed.inject(AuthStore).isLoggedIn()) {
        expect(element.querySelector('app-wallet button')).not.toBeNull();
      }
      expect(element.querySelector('app-reputation')).not.toBeNull();
    });
    const links = () => [...element.querySelectorAll('main a')].map((a) => a.getAttribute('href'));
    return { fixture, element, links, router, http };
  }

  /** The answers of a trainer with an account: the Pokédex list, the captures and the reputation */
  async function answerAccount(
    { fixture, http }: Awaited<ReturnType<typeof setup>>,
    copies: ReturnType<typeof copyOf>[],
    reputation = { level: 3, points: 47, next: 120 as number | null },
  ) {
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    http
      .match(CAPTURES_URL)
      .forEach((request) =>
        request.flush(capturesOf([...new Set(copies.map((c) => c.pokemonId))])),
      );
    http.match(COPIES_URL).forEach((request) => request.flush({ copies, boxSize: 30, boxes: 8 }));
    http.match(REPUTATION_URL).forEach((request) => request.flush(reputation));
    // The rewards are asked for once the reputation is there
    let rewards: ReturnType<typeof http.match> = [];
    await vi.waitFor(() => {
      rewards = http.match(REWARDS_URL);
      expect(rewards).toHaveLength(1);
    });
    rewards[0].flush({ pending: 2, rewards: [] });
    http.expectOne(ZONES_URL).flush(battleZones(22, ['costa']));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('invites a visitor to log in or sign up and keeps the cards of the sections', async () => {
    const { element, links, router } = await setup();

    expect(links()).toEqual(['/battles', '/arcade', '/idle', '/training']);
    expect(element.querySelector('[data-testid="progress"]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();

    element.querySelector<HTMLButtonElement>('[data-testid="login"]')!.click();
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/login');
    element.querySelector<HTMLButtonElement>('[data-testid="register"]')!.click();
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/register');
    expect(TestBed.inject(AuthStore).isLoggedIn()).toBe(false);
  });

  it('shows the progress, the latest species and the partner of an account', async () => {
    storeSession();
    const setupResult = await setup();
    await answerAccount(setupResult, [
      copyOf({ id: 1, pokemonId: 1, capturedAt: '2026-01-01T00:00:00Z', teamSlot: 0 }),
      copyOf({ id: 2, pokemonId: 3, capturedAt: '2026-01-03T00:00:00Z', teamSlot: 1 }),
      copyOf({ id: 3, pokemonId: 1, capturedAt: '2026-01-05T00:00:00Z' }),
    ]);
    const { element, links } = setupResult;

    expect(element.textContent).toContain(`2 / ${SPECIES_COUNT}`);
    expect(element.textContent).toContain('47 / 120');
    expect(element.querySelector('[data-testid="pending-rewards"] .pg-dot')?.textContent).toBe('2');
    // The latest registered is Venusaur: Bulbasaur was first caught before, whatever came after
    expect(element.textContent).toContain('Venusaur');
    // And the partner is the first of the team
    expect(element.querySelector('img[alt="Bulbasaur"]')).not.toBeNull();
    expect(links()).toContain('/reputation');
    // It only tells how many zones there are: seeing them is for their own screen
    expect(element.querySelector('[data-testid="open-zones"]')?.textContent).toBe(
      '3 of 8 zones open',
    );
    setupResult.http.expectNone(`${ZONES_URL}/seen`);
    // The part of the Pokédex depends on how many species there are, so it is not in the snapshot
    const percent = Math.round((2 / SPECIES_COUNT) * 100);
    const progress = element.querySelector('[data-testid="progress"]')!;
    expect(progress.querySelector<HTMLElement>('.pg-bar i')?.style.width).toBe(`${percent}%`);
    expect(progress.querySelector('p b')?.textContent).toBe(`${percent} %`);
    expect(
      snapshotHtml(element)
        .replace(`width: ${percent}%`, 'width: {percent}%')
        .replace(`${percent} %`, '{percent} %'),
    ).toMatchSnapshot();
  });

  it('shows the gym leaders off, with no way in and no medals', async () => {
    const { element } = await setup();
    const card = element.querySelector('[data-mode="leaders"]')!;

    expect(card.querySelector('a')).toBeNull();
    const button = card.querySelector<HTMLButtonElement>('[data-testid="play-leaders"]')!;
    expect(button.disabled).toBe(true);
    expect(button.textContent?.trim()).toBe('Coming soon');
    expect(card.querySelector('[data-testid="medals"]')!.getAttribute('aria-label')).toBe(
      '0 of 8 badges',
    );
    expect(card.querySelectorAll('.medal-missing')).toHaveLength(8);
  });

  it('colours the medals won', async () => {
    TestBed.overrideProvider(MEDALS_WON, { useValue: signal(3) });
    const { element } = await setup();
    expect(element.querySelectorAll('.medal-missing')).toHaveLength(5);
  });

  it.each([
    [{ level: 3, points: 89, next: 120 }, 'home.nextLevelFar'],
    [{ level: 3, points: 90, next: 120 }, 'home.nextLevelClose'],
    [{ level: 100, points: 0, next: null }, 'reputation.barMax'],
  ])('says how far the next level is with %o', async (reputation, key) => {
    storeSession();
    const context = await setup();
    await answerAccount(context, [], reputation);

    expect(context.element.querySelector('[data-testid="progress"]')!.textContent).toContain(
      TestBed.inject(LanguageService).translate(key as TranslationKey),
    );
  });

  it('asks for the first capture and keeps the place of the partner when there is none', async () => {
    storeSession();
    const setupResult = await setup();
    await answerAccount(setupResult, []);
    const { element } = setupResult;

    expect(element.textContent).toContain(`0 / ${SPECIES_COUNT}`);
    expect(element.textContent).toContain(
      TestBed.inject(LanguageService).translate('cardCollector.empty'),
    );
    expect(element.querySelector('.pg-flota')).toBeNull();
    expect(element.querySelector('.md\\:flex.h-\\[122px\\]')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
