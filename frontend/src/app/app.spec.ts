import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App, musicFor } from './app';
import { PATCH_NOTES_SEEN_KEY, PatchNotesService } from './PatchNotes/patch-notes.service';
import { SoundService } from './sound/sound.service';
import { FIRST_GENERATION_URL } from './services/pokemon.service';
import { NOTICE_FETCH, NOTICES_READ_URL, NOTICES_URL } from './services/notice.service';
import { AuthDialogService } from './services/auth-dialog.service';
import { LOADING_TIMINGS, LoadingStore } from './store/loading.store';
import { fakeImages } from './testing/image';
import { pokemonListResponse } from './testing/pokemon';
import { storeSession } from './testing/session';
import { APP_VERSION } from './version';

describe('App', () => {
  it('shows the loading screen until everything is ready', async () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ automatic: true }).provider,
        { provide: LOADING_TIMINGS, useValue: { minimumMs: 0, maximumMs: 5000 } },
      ],
    });
    // The patch notes are a deferred block
    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(App);
    TestBed.tick();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-loading-screen')).not.toBeNull();

    TestBed.inject(HttpTestingController)
      .expectOne(FIRST_GENERATION_URL)
      .flush(pokemonListResponse('bulbasaur'));

    await vi.waitFor(() => expect(element.querySelector('router-outlet')).not.toBeNull());
    expect(element.querySelector('app-loading-screen')).toBeNull();
    expect(element.innerHTML).toMatchSnapshot();
  });

  it('shows the patch notes over any page while they are open', async () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    // The patch notes are a deferred block
    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(App);
    const element = fixture.nativeElement as HTMLElement;
    const patchNotes = TestBed.inject(PatchNotesService);
    TestBed.tick();
    expect(element.querySelector('app-patch-notes')).toBeNull();

    patchNotes.show();
    await vi.waitFor(() => expect(element.querySelector('app-patch-notes dialog')).not.toBeNull());

    element.querySelector<HTMLButtonElement>('app-patch-notes button[aria-label="Close"]')!.click();
    TestBed.tick();
    expect(patchNotes.open()).toBe(false);
    expect(element.querySelector('app-patch-notes')).toBeNull();
  });

  describe('when it opens with the session of an earlier visit', () => {
    afterEach(() => localStorage.clear());

    /** Starts the app with the loading screen up, and returns the switch that takes it down */
    async function start(): Promise<ReturnType<typeof signal<boolean>>> {
      const active = signal(true);
      TestBed.configureTestingModule({
        imports: [App],
        providers: [
          provideRouter([]),
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: LoadingStore, useValue: { active, progress: signal(0) } },
          // The stream of notices stays open without saying anything
          { provide: NOTICE_FETCH, useValue: () => new Promise(() => undefined) },
        ],
      });
      await TestBed.compileComponents();
      fixture = TestBed.createComponent(App);
      TestBed.tick();
      return active;
    }

    let fixture: ComponentFixture<App>;

    it('shows the notices of the account over any page, and marks them read once closed', async () => {
      storeSession();
      const active = await start();
      active.set(false);
      const http = TestBed.inject(HttpTestingController);
      http
        .expectOne(NOTICES_URL)
        .flush({ notices: [{ id: 4, createdAt: '2026-12-01T10:00:00Z', kind: 'RESET' }] });
      const element = fixture.nativeElement as HTMLElement;
      const button = await vi.waitFor(() => {
        TestBed.tick();
        const found = element.querySelector<HTMLButtonElement>('app-reset-notice [data-close]');
        expect(found).not.toBeNull();
        return found!;
      });
      expect(button.textContent!.trim()).toBe('Got it');

      button.click();
      TestBed.tick();
      expect(http.expectOne(NOTICES_READ_URL).request.body).toEqual({ ids: [4] });
      expect(element.querySelector('app-reset-notice')).toBeNull();
    });

    it('announces the notes of a new version once the app is ready, and only once', async () => {
      storeSession();
      const active = await start();
      const patchNotes = TestBed.inject(PatchNotesService);
      expect(patchNotes.open()).toBe(false);

      active.set(false);
      TestBed.tick();
      expect(patchNotes.open()).toBe(true);
      expect(patchNotes.announced()).toBe(true);

      patchNotes.close();
      active.set(true);
      TestBed.tick();
      active.set(false);
      TestBed.tick();
      expect(patchNotes.open()).toBe(false);
    });

    it('does not announce notes already read', async () => {
      storeSession();
      localStorage.setItem(`${PATCH_NOTES_SEEN_KEY}.1`, APP_VERSION);
      const active = await start();

      active.set(false);
      TestBed.tick();
      expect(TestBed.inject(PatchNotesService).open()).toBe(false);
    });

    it('announces nothing to a visitor without an account', async () => {
      const active = await start();

      active.set(false);
      TestBed.tick();
      expect(TestBed.inject(PatchNotesService).open()).toBe(false);
    });
  });

  it('shows the login dialog over any page while it is open', async () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    // The dialog is a deferred block
    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(App);
    const element = fixture.nativeElement as HTMLElement;
    const authDialog = TestBed.inject(AuthDialogService);
    TestBed.tick();
    expect(element.querySelector('app-auth-dialog')).toBeNull();

    authDialog.open('register');
    await vi.waitFor(() =>
      expect(element.querySelector('app-auth-dialog app-register')).not.toBeNull(),
    );

    authDialog.open('login');
    await vi.waitFor(() =>
      expect(element.querySelector('app-auth-dialog app-login')).not.toBeNull(),
    );

    element.querySelector<HTMLButtonElement>('[data-testid="close-auth"]')!.click();
    TestBed.tick();
    expect(element.querySelector('app-auth-dialog')).toBeNull();
  });

  it('changes the tune when the player moves to another section', async () => {
    const empty = { path: '**', children: [] };
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([empty]), provideHttpClient(), provideHttpClientTesting()],
    });
    const playMusic = vi.spyOn(TestBed.inject(SoundService), 'playMusic');
    await TestBed.compileComponents();
    TestBed.createComponent(App);
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/pokedex');
    await router.navigateByUrl('/minigames');
    await router.navigateByUrl('/settings');
    expect(playMusic.mock.calls.flat()).toEqual(['pokedex', 'throw', 'menu']);
  });

  it('plays the tune of each section', () => {
    expect(['/shop', '/workshop', '/arcade', '/training'].map(musicFor)).toEqual([
      'shop',
      'workshop',
      'arcade',
      'training',
    ]);
    expect(['/idle', '/idle/farm', '/idle/mine?x=1'].map(musicFor)).toEqual([
      'idle',
      'farm',
      'mine',
    ]);
    expect(
      ['/', '/login', '/settings', '/pokedex', '/pokedex?x=1', '/minigames#top'].map(musicFor),
    ).toEqual(['menu', 'menu', 'menu', 'pokedex', 'pokedex', 'throw']);
  });
});
