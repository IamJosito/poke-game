import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../../services/language.service';
import { InventoryStore } from '../../../store/inventory.store';
import { snapshotHtml } from '../../../testing/html';
import { Berry, BERRIES, berryOf } from '../berries';
import { ActiveBerryComponent, berryEffectText, clockTime } from './active-berry';

describe('ActiveBerryComponent', () => {
  afterEach(() => localStorage.clear());

  function setup(compact = false, lasting = false) {
    const active = signal<{ berry: Berry; secondsLeft: number }[]>([]);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: InventoryStore,
          useValue: { activeBerries: active, lastingBerries: () => lasting },
        },
      ],
    });
    const fixture = TestBed.createComponent(ActiveBerryComponent);
    fixture.componentRef.setInput('compact', compact);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const show = async (id: string | null, secondsLeft = 180) => {
      active.set(id ? [{ berry: berryOf(id)!, secondsLeft }] : []);
      await fixture.whenStable();
    };
    const showAll = async (...berries: [string, number][]) => {
      active.set(berries.map(([id, secondsLeft]) => ({ berry: berryOf(id)!, secondsLeft })));
      await fixture.whenStable();
    };
    return { element, show, showAll };
  }

  it('shows nothing while no berry works', () => {
    const { element } = setup();

    expect(element.querySelector('[data-active-berry]')).toBeNull();
  });

  it('shows the berry working, what it does and the time it has left', async () => {
    const { element, show } = setup();

    await show('pecha-berry', 125);

    expect(element.querySelector('[data-berry-time]')!.textContent!.trim()).toBe('2:05');
    expect(element.querySelector('[data-active-berry]')!.getAttribute('aria-label')).toBe(
      'Pecha Berry is working: 2:05 left',
    );
    expect(snapshotHtml(element)).toMatchSnapshot();

    await show('pecha-berry', 124);
    expect(element.querySelector('[data-berry-time]')!.textContent!.trim()).toBe('2:04');
  });

  it('is a small chip with the time in the title bar', async () => {
    const { element, show } = setup(true);

    await show('cheri-berry', 9);

    expect(element.querySelector('[data-berry-time]')!.textContent!.trim()).toBe('0:09');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it.each([
    ['boxes', false],
    ['chips', true],
  ])('shows every berry working as %s with «lasting berries»', async (_, compact) => {
    const { element, showAll } = setup(compact, true);
    expect(element.querySelector('[data-lasting-berry]')).toBeNull();

    await showAll(['rawst-berry', 582], ['occa-berry', 365], ['cheri-berry', 78]);

    expect(
      [...element.querySelectorAll('[data-lasting-berry]')].map(
        (berry) => `${berry.getAttribute('data-lasting-berry')} ${berry.textContent!.trim()}`,
      ),
    ).toHaveLength(3);
    expect(element.querySelectorAll('[data-berry-time]')[0].textContent!.trim()).toBe('9:42');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('follows the language of the app', async () => {
    const { element, show } = setup();
    TestBed.inject(LanguageService).use('es');
    await TestBed.inject(LanguageService).ready();

    await show('roseli-berry', 60);

    expect(element.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'Baya Hibis activaAparecen más Pokémon de tipo Hada.1:00',
    );
  });
});

describe('berry texts', () => {
  it('tells what every berry does', () => {
    const language = TestBed.inject(LanguageService);

    expect(
      BERRIES.map((berry) => `${berry.id}: ${berryEffectText(berry, language)}`),
    ).toMatchSnapshot();
  });

  it('writes the time left like a clock', () => {
    expect([180, 61, 60, 9, 0.2, 0, -3].map(clockTime)).toEqual([
      '3:00',
      '1:01',
      '1:00',
      '0:09',
      '0:01',
      '0:00',
      '0:00',
    ]);
  });
});
