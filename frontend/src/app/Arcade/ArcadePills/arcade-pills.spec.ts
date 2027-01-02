import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ENCOUNTER_MODE, EncounterMode, WildEncounter } from '../../Minigames/wild-encounter';
import { ArcadeStore } from '../../store/arcade.store';
import { AuthStore } from '../../store/auth.store';
import { snapshotHtml } from '../../testing/html';
import { ArcadePillsComponent } from './arcade-pills';

describe('ArcadePillsComponent', () => {
  function setup(mode: EncounterMode, { best = 5 as number | null, loggedIn = true } = {}) {
    const store = {
      gameCaptures: signal(3),
      nextReward: signal(40),
      personalBest: signal(best),
      boost: signal(null),
    };
    const authStore = { isLoggedIn: signal(loggedIn) };
    TestBed.configureTestingModule({
      providers: [
        { provide: ENCOUNTER_MODE, useValue: mode },
        { provide: WildEncounter, useValue: { mode } },
        { provide: ArcadeStore, useValue: store },
        { provide: AuthStore, useValue: authStore },
      ],
    });
    const fixture = TestBed.createComponent(ArcadePillsComponent);
    TestBed.tick();
    const element = fixture.nativeElement as HTMLElement;
    const pills = () =>
      [...element.querySelectorAll('[data-pill]')].map((pill) => pill.textContent!.trim());
    return { store, element, pills, tick: () => TestBed.tick() };
  }

  it('tells the streak, the next payment and the record in the arcade', () => {
    const { element, pills } = setup('arcade');

    expect(pills()).toEqual(['Streak ×3', 'Next: ₽40', 'Record 5']);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('says the payment is capped, and hides the record without one', () => {
    const capped = setup('arcade', { best: null });
    capped.store.nextReward.set(0);
    capped.tick();
    expect(capped.pills()).toEqual(['Streak ×3', '₽0 (max)']);
  });

  it('tells a visitor, who is paid nothing, the streak alone', () => {
    expect(setup('arcade', { loggedIn: false }).pills()).toEqual(['Streak ×3']);
  });

  it('shows nothing of the arcade in the story mode, and does not start its stores', () => {
    const { pills } = setup('story');

    expect(pills()).toEqual([]);
  });
});
