import { TestBed } from '@angular/core/testing';
import { OWN_FIELD_LOADER } from '../shared/BattleAnimations/battle-animations.service';
import { SoundService } from '../sound/sound.service';
import { snapshotHtml } from '../testing/html';
import { BattleFieldComponent } from './battle-field';

describe('BattleFieldComponent', () => {
  afterEach(() => localStorage.clear());

  /** `drawn` when the file that draws them arrives; without it, those of Showdown are used */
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
    expect(element.querySelectorAll('.hb-rain, .hb-tint, .hb-back')).toHaveLength(0);
    expect(play).not.toHaveBeenCalled();
    fixture.destroy();
    expect(field.close).toHaveBeenCalledTimes(1);
  });

  it('is heard once when it starts without what draws it', async () => {
    const { fixture, play } = await render({ weather: { id: 'rain', turns: 5, starting: true } });
    fixture.componentRef.setInput('weather', { id: 'rain', turns: 4 });
    await fixture.whenStable();
    expect(play.mock.calls).toEqual([['whoosh']]);
  });

  it('draws the rain and the Electric Terrain, and fades them when they end', async () => {
    const { fixture, element } = await render({
      weather: { id: 'rain', turns: 5 },
      terrain: { id: 'electric', turns: 1 },
    });

    expect(labels(element)).toEqual(['Rain, 5 turns', 'Electric Terrain, Last turn']);
    expect(element.querySelector('.hb-back')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();

    fixture.componentRef.setInput('weather', { id: 'rain', turns: 1, ending: true });
    await fixture.whenStable();

    for (const selector of ['.hb-tint', '.hb-rain', '.hb-ind']) {
      expect(element.querySelector(selector)!.classList).toContain('end');
    }
    expect(element.querySelector('.hb-field')!.classList).not.toContain('end');
  });

  it('puts the background of Showdown behind the others', async () => {
    const { fixture, element } = await render({
      weather: { id: 'extremeSun' },
      terrain: { id: 'grassy', turns: 3 },
      phone: true,
    });
    expect(snapshotHtml(element)).toMatchSnapshot();

    for (const [id, file] of [
      ['sun', 'sunnyday.jpg'],
      ['heavyRain', 'raindance.jpg'],
      ['sandstorm', 'sandstorm.png'],
      ['snow', 'hail.png'],
      ['strongWinds', 'strongwind.png'],
    ]) {
      fixture.componentRef.setInput('weather', { id, turns: 2 });
      await fixture.whenStable();
      const back = element.querySelector<HTMLElement>(`.hb-back.${id}`)!;
      expect(back.style.backgroundImage).toContain(`weather-${file}`);
    }
    for (const id of ['misty', 'psychic']) {
      fixture.componentRef.setInput('terrain', { id, turns: 2 });
      await fixture.whenStable();
      expect(element.querySelector<HTMLElement>(`.hb-back.${id}`)).not.toBeNull();
    }
  });
});
