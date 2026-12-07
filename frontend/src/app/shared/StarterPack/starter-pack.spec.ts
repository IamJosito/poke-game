import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { flushGuestInventory } from '../../testing/inventory';
import { storeSession } from '../../testing/session';
import { StarterPackComponent } from './starter-pack';

describe('StarterPackComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(starterPack: number) {
    storeSession(null);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(StarterPackComponent);
    TestBed.tick();
    await flushGuestInventory(TestBed.inject(HttpTestingController), { starterPack });
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('tells a new trainer about the balls they were given, once', async () => {
    const { fixture, element } = await setup(10);

    expect(element.querySelector('[data-starter-pack]')!.textContent).toContain(
      'Here are 10 Poké Balls to start catching.',
    );
    expect(snapshotHtml(element)).toMatchSnapshot();

    element.querySelector<HTMLButtonElement>('[data-starter-ok]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('[data-starter-pack]')).toBeNull();
  });

  it('closes with Escape', async () => {
    const { fixture, element } = await setup(10);

    element.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    await fixture.whenStable();

    expect(element.querySelector('[data-starter-pack]')).toBeNull();
  });

  it('says nothing to a trainer who already had it', async () => {
    const { element } = await setup(0);

    expect(element.querySelector('[data-starter-pack]')).toBeNull();
  });
});
