import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { loadHeldItems } from '../catalog/held-items';
import { LanguageService } from '../services/language.service';
import { flushSpecies } from '../testing/friend-teams';
import { snapshotHtml } from '../testing/html';
import leftOutItems from './left-out-items.json';
import { TeamItemPickerComponent } from './team-item-picker';

describe('TeamItemPickerComponent', () => {
  async function setup(current: string | null = null) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const all = await loadHeldItems();
    const fixture = TestBed.createComponent(TeamItemPickerComponent);
    fixture.componentRef.setInput('name', 'Charizard');
    fixture.componentRef.setInput('current', current);
    fixture.componentRef.setInput('holders', new Map([['leftovers', 'Lapras']]));
    const picked = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    flushSpecies(TestBed.inject(HttpTestingController));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLButtonElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const click = async (selector: string) => {
      find(selector).click();
      await fixture.whenStable();
    };
    const search = async (text: string) => {
      const input = find<HTMLInputElement>('[data-search]');
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const shown = () =>
      [...element.querySelectorAll('[data-item]')].map((slot) => slot.getAttribute('data-item')!);
    return { all, fixture, find, click, search, shown, picked, closed };
  }

  it('shows every item but those that would do nothing, the rare ones first', async () => {
    const { all, find, shown } = await setup();
    expect(shown()).toHaveLength(all.length - leftOutItems.length);
    expect(shown()).toContain('sitrus-berry');
    for (const id of ['everstone', 'lucky-egg', 'amulet-coin', 'fire-memory', 'booster-energy']) {
      expect(shown()).not.toContain(id);
    }
    expect(all.find(({ id }) => id === shown()[0])!.rarity).toBe('rare');
    // A family with nothing in it is not a filter
    expect(find('[data-filter="rewards"]')).toBeNull();
    expect(snapshotHtml(find('[data-item="life-orb"]'))).toMatchSnapshot();
  });

  it('greys out what another one of the team holds, and says who', async () => {
    const { find } = await setup();
    const taken = find('[data-item="leftovers"]');
    expect(taken.disabled).toBe(true);
    expect(taken.querySelector('[data-reason]')!.textContent).toBe('Held by Lapras');
  });

  it('finds them by name, whatever the accents, and by family', async () => {
    const { click, search, shown, find } = await setup();
    await click('[data-filter="gems"]');
    expect(shown()).toHaveLength(18);
    await search('sitrus');
    expect(shown()).toEqual(['sitrus-berry']);
    await click('[data-filter="berries"]');
    expect(find<HTMLInputElement>('[data-search]').value).toBe('');
    expect(shown().every((id) => id.endsWith('-berry'))).toBe(true);
    await search('master ball');
    expect(find('[data-none]').textContent).toContain('No item matches.');

    TestBed.inject(LanguageService).use('es');
    await search('cinta eleccion');
    expect(shown()).toEqual(['choice-band']);
    TestBed.inject(LanguageService).use('en');
  });

  it('says what the chosen one does and gives it', async () => {
    const { click, find, picked, closed } = await setup();
    expect(find('[data-pick]').disabled).toBe(true);
    expect(find('[data-remove]')).toBeNull();
    await click('[data-item="life-orb"]');
    expect(find('[data-summary] b').textContent).toBe('Life Orb');
    expect(find('[data-description]').textContent).not.toBe('');
    await click('[data-pick]');
    expect(picked).toHaveBeenCalledExactlyOnceWith('life-orb');
    await click('[data-close-x]');
    expect(closed).toHaveBeenCalledOnce();
  });

  it('starts with the one it holds, which can be taken off', async () => {
    const { click, find, picked } = await setup('charcoal');
    expect(find('[data-item="charcoal"]').getAttribute('aria-pressed')).toBe('true');
    expect(find('[data-pick]').disabled).toBe(true);
    await click('[data-remove]');
    expect(picked).toHaveBeenCalledExactlyOnceWith(null);
  });
});
