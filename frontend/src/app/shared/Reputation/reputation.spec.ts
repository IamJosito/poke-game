import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Reputation } from '../../models/reputation.model';
import { REPUTATION_URL, REWARDS_URL } from '../../services/reputation.service';
import { CaptureStore } from '../../store/capture.store';
import { ReputationStore } from '../../store/reputation.store';
import { snapshotHtml } from '../../testing/html';
import { rewardList } from '../../testing/reputation';
import { storeSession } from '../../testing/session';
import { CALM_MOTION, NO_MOTION } from '../reduced-motion';
import { GAIN_MS, LEVEL_UP_MS, ReputationComponent, TOAST_MS } from './reputation';

describe('ReputationComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  async function setup(session = true, still = false) {
    storeSession(session ? undefined : null);
    TestBed.configureTestingModule({
      imports: [ReputationComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CaptureStore, useValue: { reload: vi.fn() } },
        { provide: NO_MOTION, useValue: () => still },
        { provide: CALM_MOTION, useValue: () => still },
      ],
    });
    const fixture = TestBed.createComponent(ReputationComponent);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    return { fixture, http, element: fixture.nativeElement as HTMLElement };
  }

  /** With the reputation and the rewards of the account loaded */
  async function loaded(reputation: Reputation, still = false) {
    const context = await setup(true, still);
    context.http.expectOne(REPUTATION_URL).flush(reputation);
    await context.fixture.whenStable();
    context.http.expectOne(REWARDS_URL).flush(rewardList());
    await context.fixture.whenStable();
    context.fixture.detectChanges();
    return context;
  }

  const text = (element: HTMLElement, selector: string) =>
    element.querySelector(selector)?.textContent?.trim();
  const fill = (element: HTMLElement) =>
    element.querySelector<HTMLElement>('[data-fill]')!.style.width;
  const button = (element: HTMLElement) =>
    element.querySelector<HTMLAnchorElement>('[data-testid="reputation"]')!;

  it('shows the level, the points and the rewards to claim, and leads to them', async () => {
    const { element } = await loaded({ level: 8, points: 160, next: 2150 });

    expect(text(element, '[data-level]')).toBe('8');
    expect(text(element, '[data-points]')).toBe('160 / 2,150 REP');
    expect(text(element, '[data-pending]')).toBe('2');
    expect(button(element).getAttribute('aria-label')).toBe(
      'Reputation: level 8, 160 of 2,150. 2 rewards to claim',
    );
    expect(snapshotHtml(element)).toMatchSnapshot();

    expect(button(element).getAttribute('href')).toBe('/reputation');
  });

  it('says the last level is the last', async () => {
    const { element } = await loaded({ level: 100, points: 0, next: 0 });

    expect(text(element, '[data-points]')).toBe('Max level');
    expect(fill(element)).toBe('100%');
    expect(button(element).getAttribute('aria-label')).toContain('Reputation: max level');
  });

  it('lights up when reputation is won', async () => {
    const { fixture, element } = await loaded({ level: 7, points: 200, next: 1000 });
    vi.useFakeTimers();

    TestBed.inject(ReputationStore).receive({ level: 7, points: 360, next: 1000 });
    fixture.detectChanges();

    expect(button(element).classList).toContain('rp-gain');
    expect(text(element, '[data-gain]')).toBe('+160 REP');
    expect(element.querySelectorAll('.rp-spark')).toHaveLength(6);
    expect(fill(element)).toBe('36%');

    vi.advanceTimersByTime(GAIN_MS);
    fixture.detectChanges();
    expect(button(element).classList).not.toContain('rp-gain');
    expect(element.querySelector('[data-gain]')).toBeNull();
  });

  it('celebrates each new level on its own', async () => {
    const { fixture, http, element } = await loaded({ level: 7, points: 90, next: 100 });
    vi.useFakeTimers();

    TestBed.inject(ReputationStore).receive({ level: 9, points: 20, next: 200 });
    fixture.detectChanges();
    http.expectOne(REWARDS_URL).flush(rewardList({ pending: 4 }));

    expect(button(element).classList).toContain('rp-up');
    expect(element.querySelector('.rp-rays')).not.toBeNull();
    expect(text(element, '[data-level]')).toBe('8');
    expect(fill(element)).toBe('0%');
    expect(text(element, '[data-toast] b')).toBe('Reputation level 8!');

    vi.advanceTimersByTime(LEVEL_UP_MS);
    fixture.detectChanges();
    expect(text(element, '[data-level]')).toBe('9');
    expect(fill(element)).toBe('10%');
    expect(text(element, '[data-toast] b')).toBe('Reputation level 9!');

    vi.advanceTimersByTime(LEVEL_UP_MS);
    fixture.detectChanges();
    expect(button(element).classList).not.toContain('rp-up');
    expect(element.querySelector('[data-toast]')).not.toBeNull();

    vi.advanceTimersByTime(TOAST_MS);
    fixture.detectChanges();
    expect(element.querySelector('[data-toast]')).toBeNull();
  });

  it('only tells the last level, without decoration, when nothing moves', async () => {
    const { fixture, http, element } = await loaded({ level: 1, points: 0, next: 100 }, true);

    TestBed.inject(ReputationStore).receive({ level: 4, points: 0, next: 100 });
    fixture.detectChanges();
    http.expectOne(REWARDS_URL).flush(rewardList());

    expect(text(element, '[data-level]')).toBe('4');
    expect(element.querySelector('.rp-rays')).toBeNull();
  });

  it('shows nothing and asks for nothing without an account', async () => {
    const { fixture, http, element } = await setup(false);
    fixture.detectChanges();

    expect(element.querySelector('[data-testid="reputation"]')).toBeNull();
    http.expectNone(REPUTATION_URL);
  });
});
