import { TestBed } from '@angular/core/testing';
import { ReputationBoost } from '../../../models/reputation.model';
import { LanguageService } from '../../../services/language.service';
import { snapshotHtml } from '../../../testing/html';
import { TIER_PILL_MS, TierPillComponent } from './tier-pill';

describe('TierPillComponent', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  function setup() {
    const fixture = TestBed.createComponent(TierPillComponent);
    const element = fixture.nativeElement as HTMLElement;
    const give = (boost: ReputationBoost | null) => {
      fixture.componentRef.setInput('boost', boost);
      fixture.detectChanges();
    };
    const pill = () => element.querySelector<HTMLElement>('[data-tier-pill]');
    const wait = (ms: number) => {
      vi.advanceTimersByTime(ms);
      fixture.detectChanges();
    };
    return { element, give, pill, wait };
  }

  const reached = (): ReputationBoost => ({ multiplier: 20, streak: 3, tierUp: true });

  it('tells the new tier for two seconds and goes away on its own', () => {
    const { element, give, pill, wait } = setup();

    give(reached());
    expect(pill()!.getAttribute('aria-label')).toBe('Streak of 3: reputation times 2');
    expect(pill()!.textContent).toContain('Streak of 3 · Reputation ×2');
    expect(pill()!.textContent).toContain('REP ×2');
    expect(element.getAttribute('role')).toBe('status');
    expect(snapshotHtml(element)).toMatchSnapshot();

    wait(TIER_PILL_MS - 1);
    expect(pill()).not.toBeNull();
    wait(1);
    expect(pill()).toBeNull();
  });

  it('says nothing when the tier has not changed, nor when nothing was multiplied', () => {
    const { give, pill } = setup();

    give(null);
    expect(pill()).toBeNull();
    give({ multiplier: 20, streak: 4, tierUp: false });
    expect(pill()).toBeNull();
  });

  it('tells each answer once, even to a scene built again', () => {
    const boost = reached();
    const first = setup();
    first.give(boost);
    expect(first.pill()).not.toBeNull();

    const again = setup();
    again.give(boost);
    expect(again.pill()).toBeNull();
  });

  it('goes away with the battle it was of', () => {
    const { give, pill } = setup();

    give(reached());
    give(null);
    expect(pill()).toBeNull();
  });

  it('writes the multiplier as the language does', async () => {
    const language = TestBed.inject(LanguageService);
    language.use('es');
    vi.useRealTimers();
    await language.ready();
    const { give, pill } = setup();

    give({ multiplier: 25, streak: 6, tierUp: true });
    expect(pill()!.textContent).toContain('Racha de 6 · Reputación ×2,5');
  });
});
