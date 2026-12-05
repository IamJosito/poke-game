import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App, musicFor } from './app';
import { SoundService } from './sound/sound.service';
import { FIRST_GENERATION_URL } from './services/pokemon.service';
import { LOADING_TIMINGS } from './store/loading.store';
import { fakeImages } from './testing/image';
import { pokemonListResponse } from './testing/pokemon';

describe('App', () => {
  it('shows the loading screen until everything is ready', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ automatic: true }).provider,
        { provide: LOADING_TIMINGS, useValue: { minimumMs: 0, maximumMs: 5000 } },
      ],
    });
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

  it('changes the tune when the player moves to another section', async () => {
    const empty = { path: '**', children: [] };
    TestBed.configureTestingModule({
      providers: [provideRouter([empty]), provideHttpClient(), provideHttpClientTesting()],
    });
    const playMusic = vi.spyOn(TestBed.inject(SoundService), 'playMusic');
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
