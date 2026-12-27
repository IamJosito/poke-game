import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CardLayout } from '../../../models/trainer.model';
import { snapshotHtml } from '../../../testing/html';
import { TrainerCardData } from './card-design';
import { CardThumbnailComponent } from './card-thumbnail';

const DATA: TrainerCardData = {
  name: 'ash',
  trainerId: '000001',
  money: 1200,
  caught: 3,
  total: 151,
  startedAt: '01/05/2023',
  sprite: { url: '/assets/trainers/red.png', name: 'Red', artist: null },
  team: [],
  medals: [],
  hall: null,
};

describe('CardThumbnailComponent', () => {
  afterEach(() => vi.restoreAllMocks());

  async function setup(layout: CardLayout) {
    // Some designs have links, which a picture never follows
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(CardThumbnailComponent);
    fixture.componentRef.setInput('layout', layout);
    fixture.componentRef.setInput('data', DATA);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('draws the design with its own component, as a picture nobody can press', async () => {
    const element = await setup('pixel');

    expect(element.getAttribute('aria-hidden')).toBe('true');
    expect(element.hasAttribute('inert')).toBe(true);
    expect(element.querySelector('app-pixel-card [data-layout="pixel"]')).not.toBeNull();
    // Not measured yet: hidden until it fits
    expect(element.querySelector<HTMLElement>('.full')!.style.visibility).toBe('hidden');
    expect(snapshotHtml(element.querySelector<HTMLElement>('.full')!)).toMatchSnapshot();
  });

  it('shrinks the full design to the width it is given', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(940);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(235);

    const element = await setup('collector');
    const full = element.querySelector<HTMLElement>('.full')!;

    expect(full.style.transform).toBe('scale(0.25)');
    expect(full.style.visibility).toBe('');
    expect(element.querySelector('app-collector-card')).not.toBeNull();
  });

  it('draws every layout of the catalog', async () => {
    const layouts: CardLayout[] = ['classic', 'journal', 'passport', 'league-pass', 'hologram'];
    for (const layout of layouts) {
      TestBed.resetTestingModule();
      const element = await setup(layout);
      expect(element.querySelector(`[data-layout="${layout}"]`)).not.toBeNull();
    }
  });
});
