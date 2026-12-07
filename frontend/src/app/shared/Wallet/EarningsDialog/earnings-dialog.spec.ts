import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../../testing/html';
import rewards from '../rewards.json';
import { REWARDS } from '../rewards';
import { EarningsDialogComponent } from './earnings-dialog';

describe('EarningsDialogComponent', () => {
  async function setup() {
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

    expect(REWARDS.storyCapture).toEqual(rewards.storyCapture);
    expect(text('[data-rarity="common"]')).toBe(`Common₽${REWARDS.storyCapture.common}`);
    expect(text('[data-rarity="legendary"]')).toBe('Legendary₽3,000');
    expect(text('[data-earn="first"] h3')).toBe(`First capture +₽${REWARDS.firstCaptureBonus}`);
    expect(text('[data-earn="arcade"]')).toContain(`₽${REWARDS.arcadePerCapture} / capture`);
    expect(text('[data-earn="arcade"]')).toContain(
      `Each capture pays ₽${REWARDS.arcadePerCapture} as soon as you win the minigame, up to ₽${REWARDS.arcadeMax} per game`,
    );
    expect(text('[data-earn="shiny"] h3')).toBe(
      `Shiny Pokémon ✦ +${REWARDS.shinyTokens} shiny token`,
    );
    // In a list, each rarity right next to what it pays
    expect(element.querySelector('[data-earn="capture"] ul')!.classList).toContain('flex-col');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('follows a change of the settings without touching the texts', async () => {
    const legendary = REWARDS.storyCapture.legendary;
    (REWARDS.storyCapture as Record<string, number>)['legendary'] = 4321;
    try {
      const { text } = await setup();
      expect(text('[data-rarity="legendary"]')).toBe('Legendary₽4,321');
    } finally {
      (REWARDS.storyCapture as Record<string, number>)['legendary'] = legendary;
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
