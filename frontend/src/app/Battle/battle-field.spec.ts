import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../testing/html';
import { BattleFieldComponent } from './battle-field';

describe('BattleFieldComponent', () => {
  afterEach(() => localStorage.clear());

  async function render(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(BattleFieldComponent);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  const labels = (element: HTMLElement) =>
    [...element.querySelectorAll('.hb-ind')].map((ind) => ind.getAttribute('aria-label'));

  it('shows nothing without weather or terrain', async () => {
    const { element } = await render({});

    expect(element.children).toHaveLength(0);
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
