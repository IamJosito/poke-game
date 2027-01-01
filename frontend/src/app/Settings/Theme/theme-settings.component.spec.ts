import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SHINY_SHOP_URL } from '../../services/shiny-shop.service';
import { TRAINER_URL } from '../../services/trainer.service';
import { shinyShopOf } from '../../testing/shiny-shop';
import { snapshotHtml } from '../../testing/html';
import { flushInventory, settle } from '../../testing/inventory';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { ThemeSettingsComponent } from './theme-settings.component';

describe('ThemeSettingsComponent', () => {
  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  async function setup(
    cosmetics: string[] = [],
    theme: string | null = null,
    upgrades: string[] = [],
    shinyTokens = 12,
  ) {
    storeSession({ ...ASH_SESSION, user: { ...ASH_SESSION.user, theme } });
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ThemeSettingsComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    await flushInventory(http, { cosmetics });
    http.expectOne(SHINY_SHOP_URL).flush(shinyShopOf({ owned: upgrades, shinyTokens }));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const options = () =>
      [...element.querySelectorAll<HTMLButtonElement>('[data-choose-theme]')].map(
        (option) => `${option.dataset['chooseTheme']} ${option.getAttribute('aria-pressed')}`,
      );
    return { fixture, http, element, options };
  }

  it('offers Kanto and the themes bought, with the one worn chosen', async () => {
    const { element, options } = await setup(['theme:league', 'card-style:pixel'], 'league');

    expect(options()).toEqual(['kanto false', 'league true']);
    expect(element.querySelector('[data-themes-shop]')!.getAttribute('href')).toBe(
      '/shop?section=themes',
    );
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('wears the theme chosen, and says when it could not', async () => {
    const { fixture, http, element, options } = await setup(['theme:forest']);
    const choose = async (id: string) => {
      element.querySelector<HTMLButtonElement>(`[data-choose-theme="${id}"]`)!.click();
      await fixture.whenStable();
    };

    // The one worn needs no saving
    await choose('kanto');
    http.expectNone(TRAINER_URL);

    await choose('forest');
    const request = http.expectOne(TRAINER_URL);
    expect(request.request.body).toEqual({ theme: 'forest' });
    request.flush({ ...ASH_SESSION.user, theme: 'forest' });
    await settle();
    await fixture.whenStable();
    expect(options()).toEqual(['kanto false', 'forest true']);
    expect(document.documentElement.getAttribute('data-theme')).toBe('forest');

    await choose('kanto');
    http.expectOne(TRAINER_URL).flush({ error: 'no' }, { status: 500, statusText: 'Error' });
    await settle();
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    expect(options()).toEqual(['kanto false', 'forest true']);
  });

  it('shows the iridescent theme locked, saying where it is got', async () => {
    const { element, options } = await setup();
    const locked = element.querySelector<HTMLElement>('[data-locked-theme="iridescent"]')!;

    expect(options()).toEqual(['kanto true']);
    expect(locked.getAttribute('href')).toBe('/shop/tokens');
    expect(locked.textContent).toContain('Got in the shiny token shop');
    expect(snapshotHtml(locked)).toMatchSnapshot();
  });

  it('only says where it is got until the door of that shop is there', async () => {
    const { element } = await setup([], null, [], 0);
    const locked = element.querySelector('[data-locked-theme="iridescent"]')!;

    expect(locked.getAttribute('href')).toBeNull();
    expect(locked.textContent).toContain('Got in the shiny token shop');
  });

  it('offers the iridescent theme with its upgrade', async () => {
    const { element, options, http } = await setup([], 'iridescent', ['iridescent-style']);

    expect(options()).toEqual(['kanto false', 'iridescent true']);
    expect(element.querySelector('[data-locked-theme]')).toBeNull();
    expect(document.documentElement.getAttribute('data-theme')).toBe('iridescent');
    expect(snapshotHtml(element.querySelector('ul')!)).toMatchSnapshot();
    http.verify();
  });
});
