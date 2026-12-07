import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GuestProgressService } from '../../services/guest-progress.service';
import { LanguageService } from '../../services/language.service';
import { TRAINER_URL } from '../../services/trainer.service';
import { snapshotHtml } from '../../testing/html';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { LanguageSelectorComponent } from './language-selector';

describe('LanguageSelectorComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(LanguageSelectorComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const choose = async (code: string) => {
      element.querySelector<HTMLButtonElement>(`button[lang="${code}"]`)!.click();
      await TestBed.inject(LanguageService).ready();
      fixture.changeDetectorRef.markForCheck();
      await fixture.whenStable();
    };
    return { fixture, element, choose, http: TestBed.inject(HttpTestingController) };
  }

  it('marks the current language and switches to the clicked one', async () => {
    const { element, choose } = await setup();
    const pressed = () =>
      [...element.querySelectorAll('button')].map((b) => b.getAttribute('aria-pressed'));
    expect(pressed()).toEqual(['false', 'true']);
    expect(snapshotHtml(element)).toMatchSnapshot('English');

    await choose('es');

    expect(TestBed.inject(LanguageService).language()).toBe('es');
    expect(pressed()).toEqual(['true', 'false']);
    expect(snapshotHtml(element)).toMatchSnapshot('Spanish');
  });

  it('keeps the choice of a guest in this browser, for the account they may create', async () => {
    const { choose, http } = await setup();

    await choose('es');
    await choose('es');

    expect(TestBed.inject(GuestProgressService).trainer()).toEqual({ language: 'es' });
    http.verify();
  });

  it('keeps the choice of a logged in trainer with their account', async () => {
    storeSession();
    const { choose, http } = await setup();

    await choose('es');

    const request = http.expectOne(TRAINER_URL);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ language: 'es' });
    request.flush({ ...ASH_SESSION.user, language: 'es' });
  });
});
