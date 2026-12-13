import { TestBed } from '@angular/core/testing';
import { storeSession } from '../../testing/session';
import { provideRouter } from '@angular/router';
import { TranslationKey } from '../../i18n/translations';
import { LanguageService } from '../../services/language.service';
import { snapshotHtml } from '../../testing/html';
import { LOADING_PHRASES, LoadingScreenComponent, PHRASE_INTERVAL_MS } from './loading-screen';

describe('LoadingScreenComponent', () => {
  afterEach(() => {
    // The spies go first: they wrap the fake timers, which are removed after
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  async function setup() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(LoadingScreenComponent);
    fixture.componentRef.setInput('progress', 40);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('shows the walking pokemon and the progress', async () => {
    const { element } = await setup();

    expect(element.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('40');
    expect(element.querySelectorAll('img[alt=""]')).toHaveLength(4);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('changes the phrase while the user waits and starts over at the end', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const started = vi.spyOn(globalThis, 'setInterval');
    const stopped = vi.spyOn(globalThis, 'clearInterval');
    const { fixture, element } = await setup();
    const language = TestBed.inject(LanguageService);
    const shows = (phrase: TranslationKey) =>
      expect(element.textContent).toContain(language.translate(phrase));

    shows(LOADING_PHRASES[0]);
    vi.advanceTimersByTime(PHRASE_INTERVAL_MS);
    await fixture.whenStable();
    shows(LOADING_PHRASES[1]);
    vi.advanceTimersByTime(PHRASE_INTERVAL_MS * (LOADING_PHRASES.length - 1));
    await fixture.whenStable();
    shows(LOADING_PHRASES[0]);

    fixture.destroy();
    const phrases = started.mock.calls.findIndex(([, wait]) => wait === PHRASE_INTERVAL_MS);
    expect(stopped).toHaveBeenCalledWith(started.mock.results[phrases].value);
  });

  it('has no menu, box or links, even for logged in users', async () => {
    storeSession();
    const fixture = TestBed.createComponent(LoadingScreenComponent);
    fixture.componentRef.setInput('progress', 0);
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    for (const tag of ['app-sidebar', 'app-footer-info', 'app-upcoming-menu']) {
      expect(element.querySelector(tag)).toBeNull();
    }
    localStorage.clear();
  });
});
