import { TestBed } from '@angular/core/testing';
import { OWN_FIELD_LOADER } from '../shared/BattleAnimations/battle-animations.service';
import { snapshotHtml } from '../testing/html';
import { SoundService } from '../sound/sound.service';
import { BattleFieldComponent } from './battle-field';

describe('BattleFieldComponent', () => {
  afterEach(() => localStorage.clear());

  /** `drawn` when the file that draws them arrives; without it, nothing is drawn */
  async function render(inputs: Record<string, unknown>, drawn = false) {
    const field = { set: vi.fn(), close: vi.fn() };
    const OwnField = vi.fn(function () {
      return field;
    });
    const play = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: SoundService, useValue: { play } },
        {
          provide: OWN_FIELD_LOADER,
          useValue: () => (drawn ? Promise.resolve({ OwnField }) : Promise.reject(new Error())),
        },
      ],
    });
    const fixture = TestBed.createComponent(BattleFieldComponent);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement, field, play };
  }

  const labels = (element: HTMLElement) =>
    [...element.querySelectorAll('.hb-ind')].map((ind) => ind.getAttribute('aria-label'));

  it('shows nothing without weather or terrain', async () => {
    const { element } = await render({});

    expect(element.children).toHaveLength(0);
  });

  it('hands them to what draws them, and only shows how long they last', async () => {
    const weather = { id: 'rain', turns: 5, starting: true };
    const { fixture, element, field, play } = await render({ weather }, true);

    expect(field.set.mock.calls).toEqual([
      ['weather', weather],
      ['terrain', null],
    ]);
    expect(labels(element)).toEqual(['Rain, 5 turns']);
    expect(play).not.toHaveBeenCalled();
    fixture.destroy();
    expect(field.close).toHaveBeenCalledTimes(1);
  });

  it('shows the hazards of each side apart, those of the rival after the weather', async () => {
    const { element } = await render({
      weather: { id: 'rain', turns: 4 },
      terrain: { id: 'grassy', turns: 3 },
      rival: { spikes: 3, 'stealth-rock': 1, 'toxic-spikes': 2 },
      own: { 'toxic-spikes': 1 },
    });

    const [rival, own] = element.querySelectorAll<HTMLElement>('.hb-inds');
    expect(labels(rival)).toEqual([
      'Rain, 4 turns',
      'Grassy Terrain, 3 turns',
      'Spikes, 3 layers',
      'Stealth Rock',
      'Toxic Spikes, 2 layers',
    ]);
    expect(labels(own)).toEqual(['Toxic Spikes']);
    expect(own.classList).toContain('own');
    expect(snapshotHtml(rival.querySelector('.hb-hazards')!)).toMatchSnapshot();
  });

  it('is heard once when it starts without what draws it', async () => {
    const { fixture, play } = await render({ weather: { id: 'rain', turns: 5, starting: true } });
    fixture.componentRef.setInput('weather', { id: 'rain', turns: 4 });
    await fixture.whenStable();
    expect(play.mock.calls).toEqual([['whoosh']]);
  });

  it('counts the 8 turns of those an item makes longer', async () => {
    const { element } = await render({
      weather: { id: 'sandstorm', turns: 8 },
      terrain: { id: 'psychic', turns: 8 },
    });
    expect(labels(element)).toEqual(['Sandstorm, 8 turns', 'Psychic Terrain, 8 turns']);
  });

  it('shows how long each one lasts, and fades it when it ends', async () => {
    const { fixture, element } = await render({
      weather: { id: 'rain', turns: 5 },
      terrain: { id: 'electric', turns: 1 },
    });
    expect(labels(element)).toEqual(['Rain, 5 turns', 'Electric Terrain, Last turn']);

    fixture.componentRef.setInput('weather', { id: 'rain', turns: 1, ending: true });
    await fixture.whenStable();

    const [rain, electric] = element.querySelectorAll('.hb-ind');
    expect(rain.classList).toContain('end');
    expect(electric.classList).not.toContain('end');
  });
});
