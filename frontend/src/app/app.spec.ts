import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App, musicFor } from './app';
import { PatchNotesService } from './PatchNotes/patch-notes.service';
import { SoundService } from './sound/sound.service';
import { FIRST_GENERATION_URL } from './services/pokemon.service';
import { AuthDialogService } from './services/auth-dialog.service';
import { LOADING_TIMINGS } from './store/loading.store';
import { fakeImages } from './testing/image';
import { pokemonListResponse } from './testing/pokemon';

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
    expect(playMusic.mock.calls.flat()).toEqual(['pokedex', 'wild', 'menu']);
  });

  it('plays the tune of each section', () => {
    expect(
      ['/', '/login', '/settings', '/pokedex', '/pokedex?x=1', '/minigames#top'].map(musicFor),
    ).toEqual(['menu', 'menu', 'menu', 'pokedex', 'pokedex', 'wild']);
  });
});
