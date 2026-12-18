import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { REPUTATION_URL } from '../../services/reputation.service';
import { snapshotHtml } from '../../testing/html';
import { storeSession } from '../../testing/session';
import { ReputationComponent } from './reputation';

describe('ReputationComponent', () => {
  afterEach(() => localStorage.clear());

  function setup(session = true) {
    storeSession(session ? undefined : null);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ReputationComponent);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    return { fixture, http, element: fixture.nativeElement as HTMLElement };
  }

  it('shows the level of the account and opens the explanation when pressed', async () => {
    const { fixture, http, element } = setup();
    http
      .expectOne(REPUTATION_URL)
      .flush({ level: 3, points: 40, next: 120, locked: false, saved: 0 });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelector('[data-level]')!.textContent).toBe('Lv. 3');
    expect(snapshotHtml(element)).toMatchSnapshot();

    element.querySelector<HTMLButtonElement>('[data-testid="reputation"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(element.querySelector('[data-reputation]')).not.toBeNull();

    element.querySelector<HTMLElement>('[data-close]')!.click();
    fixture.detectChanges();
    expect(element.querySelector('[data-reputation]')).toBeNull();
  });

  it('shows the locked state', async () => {
    const { fixture, http, element } = setup();
    http
      .expectOne(REPUTATION_URL)
      .flush({ level: 3, points: 40, next: 120, locked: true, saved: 0 });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelector('[data-locked="true"]')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('shows nothing and asks for nothing without an account', () => {
    const { fixture, http, element } = setup(false);
    fixture.detectChanges();

    expect(element.querySelector('[data-testid="reputation"]')).toBeNull();
    http.expectNone(REPUTATION_URL);
  });
});
