import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LanguageService } from '../../../services/language.service';
import { snapshotHtml } from '../../../testing/html';
import { REWARDS } from '../rewards';
import { EarningsDialogComponent } from './earnings-dialog';

describe('EarningsDialogComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup() {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '**', children: [] }])] });
    const fixture = TestBed.createComponent(EarningsDialogComponent);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const text = (selector: string) =>
      element.querySelector(selector)!.textContent!.replace(/\s+/g, ' ').trim();
    return { fixture, element, closed, text };
  }

  it('tells what each thing pays, with the amounts of the settings', async () => {
    const { element, text } = await setup();

    expect(
      ['common', 'uncommon', 'rare', 'legendary'].map((it) => text(`[data-rarity="${it}"]`)),
    ).toEqual([
      'Catch: Common₽300',
      'Catch: Uncommon₽900',
      'Catch: Rare₽1,800',
      'Catch: Legendary₽3,000',
    ]);
    expect(text('[data-earn="first"]')).toBe('First catch of a species+₽500');
    expect(text('[data-earn="shiny"]')).toBe('Shiny Pokémon+1 shiny token');
    expect(text('[data-earn="trainers"]')).toBe('Battles against trainersBy zone and streak');
    expect(text('[data-earn="arcade"]')).toBe(
      `Each Arcade catch₽${REWARDS.arcadePerCapture}, up to ₽${REWARDS.arcadeMax}`,
    );
    expect(text('[data-earn="reputation"]')).toBe('Reputation levels₽ and shiny tokens');
    expect(element.querySelector('[data-close]')!.getAttribute('href')).toBe('/shop');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('lists the catches in Spanish too', async () => {
    const { fixture, text } = await setup();
    const language = TestBed.inject(LanguageService);
    language.use('es');
    await language.ready();
    await fixture.whenStable();

    expect(text('[data-rarity="uncommon"]')).toBe('Captura: Poco común₽900');
    expect(text('[data-earn="first"]')).toBe('Primera captura de una especie+₽500');
    expect(text('[data-earn="shiny"]')).toBe('Pokémon shiny+1 token shiny');
  });

  it('follows a change of the settings without touching the texts', async () => {
    const amounts = REWARDS as { arcadeMax: number };
    const { arcadeMax } = amounts;
    amounts.arcadeMax = 4321;
    try {
      const { text } = await setup();
      expect(text('[data-earn="arcade"]')).toContain('up to ₽4,321');
    } finally {
      amounts.arcadeMax = arcadeMax;
    }
  });

  it('closes with the button, Escape or a click outside, but not with one inside', async () => {
    const { element, closed } = await setup();
    const dialog = element.querySelector('dialog')!;
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      right: 300,
      top: 100,
      bottom: 300,
    } as DOMRect);
    const mouse = (target: Element, type: string, clientX: number, clientY: number) =>
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, clientY }));

    mouse(dialog, 'pointerdown', 150, 150);
    mouse(dialog, 'click', 150, 150);
    mouse(dialog, 'pointerdown', 150, 150);
    mouse(dialog, 'click', 50, 50);
    expect(closed).not.toHaveBeenCalled();

    mouse(dialog, 'pointerdown', 50, 50);
    mouse(dialog, 'click', 50, 50);
    element.querySelector<HTMLButtonElement>('[data-close]')!.click();
    const escape = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(escape);

    expect(escape.defaultPrevented).toBe(true);
    expect(closed).toHaveBeenCalledTimes(3);
  });
});
