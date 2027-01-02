import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../testing/html';
import { TeamExperienceRow } from './battle-view';
import { TeamExperienceComponent } from './team-experience';

const row = (index: number, changes: Partial<TeamExperienceRow> = {}): TeamExperienceRow => ({
  index,
  name: `Pokémon ${index}`,
  image: `/sprite-${index}.png`,
  level: 24,
  percent: 46,
  gain: 120,
  state: 'ready',
  ...changes,
});

describe('TeamExperienceComponent', () => {
  async function setup(rows: TeamExperienceRow[], phone = false) {
    const fixture = TestBed.createComponent(TeamExperienceComponent);
    fixture.componentRef.setInput('rows', rows);
    fixture.componentRef.setInput('phone', phone);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const gains = () =>
      [...element.querySelectorAll('[data-gain]')].map((gain) => gain.textContent!.trim());
    return { element, gains };
  }

  it('shows what each one of the team gets, and why some get nothing', async () => {
    const { element, gains } = await setup([
      row(0, { gain: 1240 }),
      row(1, { gain: null }),
      row(2, { gain: null, state: 'fainted' }),
      row(3, { gain: null, state: 'max', level: 100, percent: 100 }),
    ]);

    expect(gains()).toEqual(['+1,240 EXP', '', 'Fainted', 'Max level']);
    expect(element.querySelectorAll('.tx-out')).toHaveLength(2);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('has smaller pictures on a phone', async () => {
    const { element } = await setup([row(0)], true);

    expect(element.querySelector('img')!.getAttribute('width')).toBe('32');
  });
});
