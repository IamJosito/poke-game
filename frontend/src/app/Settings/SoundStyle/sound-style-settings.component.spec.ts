import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TRAINER_URL } from '../../services/trainer.service';
import { SoundService } from '../../sound/sound.service';
import { snapshotHtml } from '../../testing/html';
import { flushInventory, settle } from '../../testing/inventory';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { SoundStyleSettingsComponent } from './sound-style-settings.component';

describe('SoundStyleSettingsComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(cosmetics: string[] = [], soundStyle: string | null = null) {
    storeSession({ ...ASH_SESSION, user: { ...ASH_SESSION.user, soundStyle } });
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(SoundStyleSettingsComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    await flushInventory(http, { cosmetics });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const options = () =>
      [...element.querySelectorAll<HTMLButtonElement>('[data-choose-sound-style]')].map(
        (option) => `${option.dataset['chooseSoundStyle']} ${option.getAttribute('aria-pressed')}`,
      );
    return { fixture, http, element, options };
  }

  it('offers Aventura and the packs bought, with the one worn chosen', async () => {
    const { element, options } = await setup(['soundStyle:calma', 'theme:league'], 'calma');

    expect(options()).toEqual(['aventura false', 'calma true']);
    expect(element.querySelector('[data-music-shop]')!.getAttribute('href')).toBe(
      '/shop?section=music',
    );
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('wears the pack chosen at once, and says when it could not', async () => {
    const { fixture, http, element, options } = await setup(['soundStyle:neon']);
    const choose = async (id: string) => {
      element.querySelector<HTMLButtonElement>(`[data-choose-sound-style="${id}"]`)!.click();
      await fixture.whenStable();
    };

    await choose('aventura');
    http.expectNone(TRAINER_URL);

    await choose('neon');
    const request = http.expectOne(TRAINER_URL);
    expect(request.request.body).toEqual({ soundStyle: 'neon' });
    request.flush({ ...ASH_SESSION.user, soundStyle: 'neon' });
    await settle();
    await fixture.whenStable();
    expect(options()).toEqual(['aventura false', 'neon true']);
    expect(TestBed.inject(SoundService).style()).toBe('neon');

    await choose('aventura');
    http.expectOne(TRAINER_URL).flush({ error: 'no' }, { status: 500, statusText: 'Error' });
    await settle();
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
  });
});
