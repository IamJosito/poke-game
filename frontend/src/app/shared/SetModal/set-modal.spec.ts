import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BatchSetDraft } from '../../models/admin.model';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { snapshotHtml } from '../../testing/html';
import { pokemonListResponse } from '../../testing/pokemon';
import { DEFAULT_SET_ICON } from '../IconPicker/icon-source';
import { SetModalComponent } from './set-modal';

describe('SetModalComponent', () => {
  const EMPTY: BatchSetDraft = { name: '', icon: DEFAULT_SET_ICON, resources: [] };

  async function setup(initial: BatchSetDraft, startingBatch = false) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(SetModalComponent);
    fixture.componentRef.setInput('heading', 'Edit set');
    fixture.componentRef.setInput('initial', initial);
    fixture.componentRef.setInput('startingBatch', startingBatch);
    const saved = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.saved.subscribe(saved);
    fixture.componentInstance.closed.subscribe(closed);
    const element = fixture.nativeElement as HTMLElement;
    TestBed.tick();
    TestBed.inject(HttpTestingController)
      .expectOne(FIRST_GENERATION_URL)
      .flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const click = async (selector: string) => {
      find(selector).click();
      await fixture.whenStable();
    };
    const type = async (text: string) => {
      const field = find<HTMLInputElement>('[data-set-name]');
      field.value = text;
      field.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const save = () => find<HTMLButtonElement>('[data-save]');
    return { fixture, element, find, click, type, save, saved, closed };
  }

  it('saves the name, the icon and the resources chosen over it, ignoring repeated ones', async () => {
    const { element, find, click, type, save, saved } = await setup({
      ...EMPTY,
      resources: [{ itemId: 'poke-ball', quantity: 3 }],
    });
    expect(save().disabled).toBe(true);

    await type('  Starter  ');
    await click('[data-set-add]');
    expect(find('[data-resource-picker] [data-add]').textContent).toContain('Add to the set (0)');
    await click('[data-tile="item:poke-ball"]');
    await click('[data-tile="item:great-ball"]');
    await click('[data-resource-picker] [data-add]');
    expect(element.querySelector('[data-resource-picker]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-tab="icon"]');
    await click('[data-icon="sprites:sprites/items/great-ball.png"]');
    expect(find<HTMLImageElement>('[data-set-icon]').src).toContain('great-ball.png');

    await click('[data-save]');
    expect(saved).toHaveBeenCalledWith({
      name: 'Starter',
      icon: 'sprites:sprites/items/great-ball.png',
      resources: [
        { itemId: 'poke-ball', quantity: 3 },
        { itemId: 'great-ball', quantity: 10 },
      ],
      limit: { uses: 5, reset: 'DAILY' },
    });
  });

  it('chooses the limit of the testers, which between dates needs both of them', async () => {
    const { element, find, click, save, saved } = await setup({
      name: 'Balls',
      icon: DEFAULT_SET_ICON,
      resources: [{ itemId: 'poke-ball', quantity: 3 }],
      limit: { uses: 2, reset: 'DATES', from: '2026-03-10', to: null },
    });
    expect(save().disabled).toBe(true);
    expect(element.querySelector('[data-incomplete-limit]')).not.toBeNull();

    await click('[data-tab="limit"]');
    expect(element.querySelector('[data-incomplete-limit]')).toBeNull();
    expect(snapshotHtml(element.querySelector('app-limit-editor')!)).toMatchSnapshot();

    await click('[data-day="2026-03-20"]');
    expect(find('[data-limit-phrase]').textContent).toContain('Mar 20, 2026');
    await click('[data-save]');
    expect(saved).toHaveBeenLastCalledWith(
      expect.objectContaining({
        limit: { uses: 2, reset: 'DATES', from: '2026-03-10', to: '2026-03-20' },
      }),
    );

    await click('[data-reset="HOURS"]');
    find('[data-every] [data-more]').click();
    await click('[data-save]');
    expect(saved).toHaveBeenLastCalledWith(
      expect.objectContaining({ limit: { uses: 2, reset: 'HOURS', every: 2 } }),
    );
  });

  it('edits the starting batch without name or icon, which may be left empty', async () => {
    const { element, click, save, saved } = await setup(
      { ...EMPTY, resources: [{ pokemonId: 25, quantity: 101 }] },
      true,
    );

    expect(element.querySelector('[data-set-name]')).toBeNull();
    expect(element.querySelector('[data-tab]')).toBeNull();
    expect(element.querySelector('[data-too-many]')!.textContent).toContain('100');
    expect(save().disabled).toBe(true);

    await click('[data-take-out]');
    expect(element.querySelector('[data-set-empty]')).not.toBeNull();
    await click('[data-save]');
    expect(saved).toHaveBeenCalledWith({ ...EMPTY, resources: [] });
  });

  it('warns about too many lines, shows why it was refused and closes', async () => {
    const resources = Array.from({ length: 501 }, (_, index) => ({
      itemId: `item-${index}`,
      quantity: 1,
    }));
    const { fixture, element, find, click, closed } = await setup({ ...EMPTY, resources }, true);

    expect(element.querySelector('[data-too-many-lines]')).not.toBeNull();
    fixture.componentRef.setInput('error', 'adminSets.invalidIcon');
    await fixture.whenStable();
    expect(find('[data-set-error]').textContent).toContain('That icon cannot be used.');

    await click('[data-cancel]');
    find('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(closed).toHaveBeenCalledTimes(2);
  });
});
