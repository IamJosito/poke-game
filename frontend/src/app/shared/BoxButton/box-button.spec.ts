import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CAPTURES_URL, COPIES_URL } from '../../services/capture.service';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { pokemonListResponse } from '../../testing/pokemon';
import { snapshotHtml } from '../../testing/html';
import { storeSession } from '../../testing/session';
import { BoxButtonComponent } from './box-button';

describe('BoxButtonComponent', () => {
  afterEach(() => localStorage.clear());

  beforeEach(async () => {
    storeSession();
    TestBed.configureTestingModule({
      imports: [BoxButtonComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    // The Box is a deferred block
    await TestBed.compileComponents();
  });

  async function setup() {
    const fixture = TestBed.createComponent(BoxButtonComponent);
    // Focus only moves to elements of the document
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const toggle = () => element.querySelector<HTMLButtonElement>(':scope > button')!;
    return { fixture, element, toggle, http: TestBed.inject(HttpTestingController) };
  }

  it('is a button with the icon of the Box and nothing opened', async () => {
    const { element, toggle } = await setup();

    expect(toggle().getAttribute('aria-label')).toBe('Open the Pokémon Box');
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(toggle().querySelector('svg')).not.toBeNull();
    expect(element.querySelector('app-box')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('opens the Box over the screen and gives the focus back when it closes', async () => {
    const { fixture, element, toggle, http } = await setup();

    toggle().click();
    // The page is not stable until the Box has what it asked for
    await vi.waitFor(() => {
      TestBed.tick();
      http.expectOne(COPIES_URL).flush({ copies: [], boxSize: 30 });
    });
    http.expectOne(CAPTURES_URL).flush({ captures: [] });
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse());
    await fixture.whenStable();

    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('app-box dialog')).not.toBeNull();

    [...element.querySelectorAll('app-box button')]
      .find((button) => button.textContent?.trim() === 'Close')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await fixture.whenStable();

    expect(element.querySelector('app-box')).toBeNull();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle());
  });
});
