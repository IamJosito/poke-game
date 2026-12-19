import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CaptureAnimator } from '../../Minigames/CircleCatch/capture-animator';
import { snapshotHtml } from '../../testing/html';
import { flushEffects } from '../../testing/effects';
import { settle } from '../../testing/inventory';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { CartStore } from '../cart.store';
import { EffectShelfComponent } from './effect-shelf';

describe('EffectShelfComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup({
    loggedIn = true,
    owned = ['poke-ball'],
    throws = [] as { ballType: string; effectId: string }[],
  } = {}) {
    storeSession(loggedIn ? ASH_SESSION : null);
    const move = () => vi.fn(() => Promise.resolve());
    const animator = {
      offset: vi.fn(() => ({ x: 0, y: -200 })),
      fly: vi.fn((..._: unknown[]) => Promise.resolve()),
      absorb: move(),
      celebrate: move(),
      reset: vi.fn(),
      clear: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CaptureAnimator, useValue: animator },
      ],
    });
    const fixture = TestBed.createComponent(EffectShelfComponent);
    TestBed.tick();
    if (loggedIn) {
      await flushEffects(TestBed.inject(HttpTestingController), owned, throws);
    }
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const click = async (selector: string) => {
      find(selector)!.click();
      TestBed.tick();
      await settle();
    };
    const state = (id: string) => find(`[data-item="${id}"] [data-state]`)?.dataset['state'];
    return { element, find, click, state, animator, cart: TestBed.inject(CartStore) };
  }

  it('asks visitors to log in', async () => {
    const { element } = await setup({ loggedIn: false });

    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('shows each effect as it can be had, owned or in use', async () => {
    const { element, state } = await setup({
      owned: ['poke-ball', 'master-ball', 'dusk-ball'],
      throws: [{ ballType: 'great-ball', effectId: 'dusk-ball' }],
    });

    expect(state('poke-ball')).toBe('owned');
    expect(state('dusk-ball')).toBe('inUse');
    expect(state('master-ball')).toBe('owned');
    expect(state('great-ball')).toBe('get');
    expect(state('ultra-ball')).toBe('add');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('puts an effect in the cart and takes it out, once', async () => {
    const { click, state, cart } = await setup();

    await click('[data-item="ultra-ball"] [data-state]');
    expect(cart.lines()).toEqual([{ kind: 'effect', id: 'ultra-ball', quantity: 1 }]);
    expect(state('ultra-ball')).toBe('inCart');

    await click('[data-item="ultra-ball"] [data-state]');
    expect(cart.lines()).toEqual([]);
    await click('[data-item="great-ball"] [data-state]');
    expect(cart.quantity('effect', 'great-ball')).toBe(1);
  });

  it('filters by level, and tries an effect on the preview', async () => {
    const { element, find, click, animator } = await setup();

    await click('[data-filter="3"]');
    const shown = [...element.querySelectorAll('[data-item]')].map((item) =>
      item.getAttribute('data-item'),
    );
    expect(shown).toEqual([
      'master-ball',
      'love-ball',
      'beast-ball',
      'lastrange-ball',
      'laorigin-ball',
    ]);

    const before = animator.fly.mock.calls.length;
    await click('[data-item="master-ball"] [data-try]');
    expect(find('[data-effect-title]')!.textContent).toContain('Master Ball effect');
    expect(animator.fly.mock.calls.length).toBeGreaterThan(before);
    expect(animator.fly.mock.calls.at(-1)![1]).toMatchObject({ flight: 'corkscrew' });

    await click('[data-replay]');
    expect(animator.fly.mock.calls.length).toBeGreaterThan(before + 1);
  });
});
