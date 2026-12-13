import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PRICES_URL } from '../../services/price.service';
import { TRAINER_URL } from '../../services/trainer.service';
import { snapshotHtml } from '../../testing/html';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { flushInventory, settle } from '../../testing/inventory';
import { PriceStore } from '../../store/price.store';
import { TRAINER_SPRITES } from '../catalog/catalog';
import { CharacterPickerComponent } from './character-picker';

describe('CharacterPickerComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(cosmetics: string[] = []) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(CharacterPickerComponent);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    await flushInventory(TestBed.inject(HttpTestingController), { cosmetics });
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const dialog = () => element.querySelector('dialog')!;
    const button = (selector: string) => element.querySelector<HTMLButtonElement>(selector)!;
    const press = async (selector: string) => {
      button(selector).click();
      await fixture.whenStable();
    };
    const disabled = () =>
      [...element.querySelectorAll<HTMLButtonElement>('[data-sprite]:disabled')].map(
        (option) => option.dataset['sprite'],
      );
    return {
      element,
      dialog,
      button,
      press,
      disabled,
      closed,
      http: TestBed.inject(HttpTestingController),
    };
  }

  const paid = TRAINER_SPRITES.filter(({ price }) => price > 0).map(({ id }) => id);

  it('unlocks the characters bought in the shop', async () => {
    const { button, disabled } = await setup(['trainer-sprite:brock']);

    expect(disabled()).toEqual(paid.filter((id) => id !== 'brock'));
    expect(button('[data-sprite="brock"]').textContent).not.toContain('🔒');
    expect(button('[data-sprite="misty"]').title).toBe('Buy it in the shop');
  });

  it('offers every sprite, with the paid ones locked until they are bought', async () => {
    const { element, button, disabled } = await setup();

    expect(element.querySelectorAll('[data-sprite]')).toHaveLength(TRAINER_SPRITES.length);
    expect(disabled()).toEqual(paid);
    expect(button('[data-sprite="red"]').getAttribute('aria-pressed')).toBe('true');
    expect(button('[data-sprite="brendan"]').textContent).toContain('hyo-oppa');
    expect(snapshotHtml(button('[data-sprite="red"]'))).toMatchSnapshot();
    expect(snapshotHtml(element.querySelector('header')!)).toMatchSnapshot();
  });

  it('asks the price an admin set for a character', async () => {
    const { button, http } = await setup();

    void TestBed.inject(PriceStore).load();
    http.expectOne(PRICES_URL).flush({
      prices: [{ kind: 'trainer-sprite', id: 'brock', price: 1234 }],
    });

    await vi.waitFor(() =>
      expect(button('[data-sprite="brock"]').textContent).toContain('🔒 ₽1,234'),
    );
    await settle();
  });

  it('keeps the way back outside the list that scrolls', async () => {
    const { element, button } = await setup();
    const scrolling = element.querySelector('article > div')!;

    expect(scrolling.classList).toContain('overflow-y-auto');
    expect(scrolling.contains(button('[data-testid="back-to-card"]'))).toBe(false);
  });

  it('changes the character once the API saves it, without dimming the others', async () => {
    const { button, press, disabled, http } = await setup();

    await press('[data-sprite="lyra"]');
    // Nothing else changes while it is saved, so the other characters do not blink
    expect(disabled()).toEqual(paid);
    const request = http.expectOne(TRAINER_URL);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ trainerSprite: 'lyra' });
    request.flush({ ...ASH_SESSION.user, trainerSprite: 'lyra' });

    await vi.waitFor(() =>
      expect(button('[data-sprite="lyra"]').getAttribute('aria-pressed')).toBe('true'),
    );
  });

  it('says when the character cannot be saved', async () => {
    const { element, press, http } = await setup();

    await press('[data-sprite="lyra"]');
    http.expectOne(TRAINER_URL).flush('boom', { status: 500, statusText: 'Error' });

    await vi.waitFor(() =>
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not save'),
    );
  });

  it('closes with the back button, Escape or a click outside', async () => {
    const { element, dialog, press, closed } = await setup();

    element.querySelector('article')!.click();
    expect(closed).not.toHaveBeenCalled();

    await press('[data-testid="back-to-card"]');
    dialog().click();
    const escape = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(escape);

    expect(closed).toHaveBeenCalledTimes(3);
    expect(escape.defaultPrevented).toBe(true);
  });
});
