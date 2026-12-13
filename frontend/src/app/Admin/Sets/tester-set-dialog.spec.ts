import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { snapshotHtml } from '../../testing/html';
import { pokemonListResponse } from '../../testing/pokemon';
import { testerSet } from '../../testing/tester-sets';
import { TesterSetDialogComponent } from './tester-set-dialog';

describe('TesterSetDialogComponent', () => {
  const NOW = Date.parse('2026-12-13T12:00:00Z');

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => vi.useRealTimers());

  async function setup(set = testerSet(), offset = 0) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(TesterSetDialogComponent);
    fixture.componentRef.setInput('set', set);
    fixture.componentRef.setInput('offset', offset);
    const applied = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.applied.subscribe(applied);
    fixture.componentInstance.closed.subscribe(closed);
    const tick = async (ms = 0) => {
      await vi.advanceTimersByTimeAsync(ms);
      fixture.detectChanges();
    };
    await tick();
    TestBed.inject(HttpTestingController)
      .expectOne(FIRST_GENERATION_URL)
      .flush(pokemonListResponse('bulbasaur'));
    await tick();
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const text = (selector: string) => find(selector).textContent!.trim();
    return { element, find, text, tick, applied, closed };
  }

  it('counts down to the reset on the clock of the server', async () => {
    const { element, find, text, tick, applied } = await setup(testerSet(), 3_600_000);

    expect(text('[data-countdown]')).toBe('11:00:00');
    expect(find('[data-elapsed]').getAttribute('aria-valuenow')).toBe('54');
    expect(element.querySelector('[data-expiry]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();

    await tick(2000);
    expect(text('[data-countdown]')).toBe('10:59:58');
    find('[data-use]').click();
    expect(applied).toHaveBeenCalled();
  });

  it('warns of a batch between dates, and has no button without uses', async () => {
    const { find, text } = await setup(
      testerSet({
        usesLeft: 0,
        limit: { uses: 2, reset: 'DATES', from: '2026-12-01', to: '2026-12-31' },
      }),
    );

    expect(text('[data-expiry]')).toContain('it expires on Dec 31, 2026.');
    expect(text('[data-use]')).toBe('No uses until the reset');
    expect(find<HTMLButtonElement>('[data-use]').disabled).toBe(true);
  });

  it('has no countdown until the first use of a period, and counts whole days', async () => {
    const limit = { uses: 2, reset: 'DAYS', every: 3 } as const;
    const { element, text, closed, find } = await setup(
      testerSet({ limit, periodStartedAt: null, resetsAt: null }),
    );

    expect(element.querySelector('[data-countdown]')).toBeNull();
    expect(text('[data-not-started]')).toContain('first use');
    expect(text('[data-reset-line]')).toBe('Uses come back every 3 days from the first use.');
    find('[data-close-x]').click();
    find('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(closed).toHaveBeenCalledTimes(2);
  });

  it('shows the days left', async () => {
    const { text } = await setup(testerSet({ resetsAt: '2026-12-15T13:00:00Z' }));

    expect(text('[data-countdown]')).toBe('2 d 01:00:00');
  });
});
