import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CaptureAnimator } from '../../Minigames/CircleCatch/capture-animator';
import { THROWS_URL } from '../../services/effect.service';
import { ToastService } from '../../shared/Toast/toast.service';
import { WorkshopStore } from '../../store/workshop.store';
import { flushEffects } from '../../testing/effects';
import { snapshotHtml } from '../../testing/html';
import { settle } from '../../testing/inventory';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { flushWorkshop } from '../../testing/workshop';
import { ThrowShelfComponent } from './throw-shelf';

describe('ThrowShelfComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup({
    recipes = ['poke-ball', 'great-ball', 'ultra-ball'],
    owned = ['poke-ball', 'master-ball'],
    throws = [] as { ballType: string; effectId: string }[],
    upgrades = [] as string[],
    shinyTokens = 12,
  } = {}) {
    storeSession(ASH_SESSION);
    const animator = {
      offset: vi.fn(() => ({ x: 0, y: -200 })),
      fly: vi.fn((..._: unknown[]) => Promise.resolve()),
      absorb: vi.fn(() => Promise.resolve()),
      celebrate: vi.fn(() => Promise.resolve()),
      reset: vi.fn(),
      clear: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CaptureAnimator, useValue: animator },
      ],
    });
    TestBed.inject(WorkshopStore).show();
    const fixture = TestBed.createComponent(ThrowShelfComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    await flushWorkshop(http, { unlockedRecipes: recipes });
    await flushEffects(http, owned, throws, upgrades, shinyTokens);
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const click = async (selector: string) => {
      find(selector)!.click();
      TestBed.tick();
      await settle();
    };
    const toasts = () =>
      TestBed.inject(ToastService)
        .toasts()
        .map(({ message }) => message);
    return { element, find, click, http, animator, toasts };
  }

  it('lists only the balls whose recipe is unlocked, thrown in parabola by default', async () => {
    const { element, animator } = await setup();

    expect(
      [...element.querySelectorAll('[data-row]')].map((row) => row.getAttribute('data-row')),
    ).toEqual(['poke-ball', 'great-ball', 'ultra-ball']);
    expect(snapshotHtml(element)).toMatchSnapshot();
    expect(animator.fly.mock.calls[0][1]).toMatchObject({ flight: 'arc' });
  });

  it('offers only the effects bought, and fits one on a type of ball', async () => {
    const { find, click, http, animator } = await setup({ owned: ['poke-ball', 'master-ball'] });

    await click('[data-row="great-ball"] [data-select-trigger]');
    const options = [...document.querySelectorAll('[data-option]')].map((option) =>
      option.getAttribute('data-option'),
    );
    expect(options).toEqual(['poke-ball', 'master-ball']);
    expect(find('[data-row="great-ball"] [data-option="master-ball"]')!.textContent).toContain(
      'Master Ball effect · Corkscrew',
    );

    await click('[data-row="great-ball"] [data-option="master-ball"]');
    const request = http.expectOne(THROWS_URL);
    expect(request.request.body).toEqual({ ballType: 'great-ball', effectId: 'master-ball' });
    request.flush({ ballType: 'great-ball', effectId: 'master-ball' });
    await settle();
    TestBed.tick();
    await settle();

    expect(find('[data-throw-detail]')!.textContent).toContain('Corkscrew');
    expect(animator.fly.mock.calls.at(-1)![1]).toMatchObject({ flight: 'corkscrew' });
  });

  it('says when the throw could not be saved', async () => {
    const { find, click, http, toasts } = await setup({
      owned: ['poke-ball', 'ultra-ball', 'master-ball'],
      throws: [{ ballType: 'ultra-ball', effectId: 'ultra-ball' }],
    });

    await click('[data-row="ultra-ball"] [data-select-trigger]');
    await click('[data-row="ultra-ball"] [data-option="master-ball"]');
    http.expectOne(THROWS_URL).flush(null, { status: 409, statusText: 'Conflict' });
    await settle();

    expect(toasts()).toEqual(['The throw could not be changed. Try again.']);
  });

  it('throws again on request, with the ball of the row tried', async () => {
    const { find, click, animator } = await setup();
    const before = animator.fly.mock.calls.length;

    await click('[data-replay]');
    expect(animator.fly.mock.calls.length).toBe(before + 1);

    await click('[data-row="ultra-ball"] [data-try]');
    expect(find('[data-throw-title]')!.textContent).toContain('Ultra Ball');
    expect(animator.fly.mock.calls.length).toBe(before + 2);
  });

  it('says so when no recipe is unlocked', async () => {
    const { find } = await setup({ recipes: [] });

    expect(find('[data-no-recipes]')).not.toBeNull();
  });

  it('says where the Sparkle is got until it is', async () => {
    const { find, element } = await setup();

    expect(find('[data-locked] a')!.getAttribute('href')).toBe('/shop/tokens');
    expect(find('[data-locked]')!.textContent).toContain('shiny token shop');
    await find('[data-row="great-ball"] [data-select-trigger]')!.click();
    TestBed.tick();
    expect(element.ownerDocument.querySelector('[data-option="sparkle-throw"]')).toBeNull();
  });

  it('only says where the Sparkle is got until the door of that shop is there', async () => {
    const { find } = await setup({ shinyTokens: 0 });

    expect(find('[data-locked]')!.textContent).toContain('shiny token shop');
    expect(find('[data-locked] a')).toBeNull();
  });

  it('offers the Sparkle with its upgrade, and shows what it does', async () => {
    const { find, animator } = await setup({
      upgrades: ['sparkle-throw'],
      throws: [{ ballType: 'poke-ball', effectId: 'sparkle-throw' }],
    });

    expect(find('[data-locked]')).toBeNull();
    expect(find('[data-throw-detail]')!.textContent).toContain('trail of sparkles');
    expect(animator.fly.mock.calls.at(-1)![1]).toMatchObject({ sparkle: true, burst: 'stars' });
    expect(snapshotHtml(find('[data-row="poke-ball"]')!)).toMatchSnapshot();
  });
});
