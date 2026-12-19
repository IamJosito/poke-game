import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { BATTLE_SPEED_KEY } from '../store/battle.store';
import { snapshotHtml } from '../testing/html';
import { SpeedSelectorComponent } from './speed-selector';

describe('SpeedSelectorComponent', () => {
  afterEach(() => localStorage.clear());

  function setup() {
    TestBed.configureTestingModule({ providers: [provideHttpClient()] });
    const fixture = TestBed.createComponent(SpeedSelectorComponent);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const pressed = () => element.querySelector('[aria-pressed="true"]')!.textContent!.trim();
    return { fixture, element, pressed };
  }

  it('starts at x1 and keeps what is chosen', () => {
    const { fixture, element, pressed } = setup();
    expect(snapshotHtml(element)).toMatchSnapshot();

    element.querySelector<HTMLElement>('[data-speed="1.5"]')!.click();
    fixture.detectChanges();

    expect(pressed()).toBe('x1.5');
    expect(localStorage.getItem(BATTLE_SPEED_KEY)).toBe('1.5');
  });

  it('starts with the speed of the last battles', () => {
    localStorage.setItem(BATTLE_SPEED_KEY, '2');

    expect(setup().pressed()).toBe('x2');
  });
});
