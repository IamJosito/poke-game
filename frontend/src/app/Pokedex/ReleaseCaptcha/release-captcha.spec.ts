import { TestBed } from '@angular/core/testing';
import { Pokemon } from '../../models/pokemon.model';
import { loadHeldItems } from '../../catalog/held-items';
import { copyOf } from '../../testing/captures';
import { snapshotHtml } from '../../testing/html';
import { ReleaseCaptchaComponent } from './release-captcha';

const pokemon = (id: number, displayName: string): Pokemon => ({
  id,
  name: displayName.toLowerCase(),
  displayName,
  artworkUrl: `artwork/${id}.png`,
  spriteUrl: `sprite/${id}.png`,
});

const PIKACHU = pokemon(25, 'Pikachu');
const POOL = [PIKACHU, pokemon(1, 'Bulbasaur'), pokemon(4, 'Charmander')];

describe('ReleaseCaptchaComponent', () => {
  afterEach(() => vi.restoreAllMocks());

  async function setup(pool = POOL) {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const fixture = TestBed.createComponent(ReleaseCaptchaComponent);
    fixture.componentRef.setInput('pokemon', PIKACHU);
    fixture.componentRef.setInput('pool', pool);
    const solved = vi.fn();
    const cancelled = vi.fn();
    fixture.componentInstance.solved.subscribe(solved);
    fixture.componentInstance.cancelled.subscribe(cancelled);
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const squares = () => [...element.querySelectorAll<HTMLButtonElement>('li button')];
    const matches = () => squares().filter((square) => square.querySelector('[alt="Pikachu"]'));
    const button = (label: string) =>
      [...element.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!;
    const click = async (...buttons: HTMLButtonElement[]) => {
      buttons.forEach((b) => b.click());
      await fixture.whenStable();
    };

    return { fixture, element, squares, matches, button, click, solved, cancelled };
  }

  it('hides a few copies of the pokemon among others', async () => {
    const { element, squares, matches, button } = await setup();

    expect(squares()).toHaveLength(9);
    expect(matches()).toHaveLength(2);
    expect(button('Release Pikachu').disabled).toBe(true);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('warns that the item it holds goes back to the bag', async () => {
    await loadHeldItems();
    const { fixture, element } = await setup();
    expect(element.querySelector('[data-leaving-items]')).toBeNull();

    fixture.componentRef.setInput('copy', copyOf({ heldItem: 'everstone' }));
    await fixture.whenStable();
    expect(element.querySelector('app-bold-text')!.textContent!.trim()).toBe(
      'It holds Everstone. When released, it goes back to your Bag.',
    );
  });

  it('is solved by picking exactly the squares with the pokemon', async () => {
    const { matches, button, click, solved } = await setup();

    await click(...matches());
    await click(button('Release Pikachu'));

    expect(solved).toHaveBeenCalledOnce();
  });

  it('deals a new board after a wrong answer', async () => {
    const { element, squares, matches, button, click, solved } = await setup();
    const wrong = squares().find((square) => !matches().includes(square))!;

    await click(...matches(), wrong);
    await click(button('Release Pikachu'));

    expect(solved).not.toHaveBeenCalled();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('new board');
    expect(squares().every((square) => square.getAttribute('aria-pressed') === 'false')).toBe(true);

    await click(squares()[0]);
    await click(squares()[0]);
    expect(squares()[0].getAttribute('aria-pressed')).toBe('false');
    expect(element.querySelector('[role="alert"]')).toBeNull();
  });

  it('can be cancelled with the button or the Escape key', async () => {
    const { element, button, click, cancelled } = await setup([PIKACHU]);

    await click(button('Cancel'));
    const escape = new Event('cancel', { cancelable: true });
    element.querySelector('dialog')!.dispatchEvent(escape);

    expect(cancelled).toHaveBeenCalledTimes(2);
    expect(escape.defaultPrevented).toBe(true);
  });
});
