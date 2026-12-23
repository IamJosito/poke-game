import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FIRST_GENERATION_URL } from '../../../services/pokemon.service';
import { SoundService } from '../../../sound/sound.service';
import { snapshotHtml } from '../../../testing/html';
import { fakeImages } from '../../../testing/image';
import { pokemonListResponse } from '../../../testing/pokemon';
import { NO_MOTION } from '../../reduced-motion';
import { TradeAnimationComponent, TradeScene } from './trade-animation';

describe('TradeAnimationComponent', () => {
  afterEach(() => vi.useRealTimers());

  /** The first three species stand for the ones of the trade */
  const SCENE: TradeScene = {
    friend: 'Cynthia',
    sent: { pokemonId: 1, shiny: false },
    received: { pokemonId: 2, shiny: true },
    evolvedTo: 3,
  };

  async function setup(scene = SCENE, { still = false } = {}) {
    vi.useFakeTimers();
    const played: string[] = [];
    const release = vi.fn(() => played.push('quiet'));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ automatic: true }).provider,
        { provide: NO_MOTION, useValue: () => still },
        {
          provide: SoundService,
          useValue: {
            play: (effect: string) => played.push(effect),
            holdMusic: (music: string) => {
              played.push(`music:${music}`);
              return release;
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(TradeAnimationComponent);
    fixture.componentRef.setInput('scene', scene);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    TestBed.inject(HttpTestingController)
      .expectOne(FIRST_GENERATION_URL)
      .flush(pokemonListResponse('kadabra', 'machoke', 'machamp'));
    const wait = async (time: number) => {
      await vi.advanceTimersByTimeAsync(time);
      TestBed.tick();
    };
    await wait(0);
    const element = fixture.nativeElement as HTMLElement;
    const message = () =>
      element
        .querySelector('[data-testid="trade-message"]')!
        .textContent!.replace(/\s+/g, ' ')
        .trim();
    return { fixture, element, played, closed, wait, message };
  }

  it('tells the trade and the evolution, with the sounds of the one after a battle', async () => {
    const { element, played, wait, message } = await setup();
    expect(message()).toBe('Sending Kadabra to Cynthia…');
    expect(snapshotHtml(element)).toMatchSnapshot();

    await wait(5300);
    expect(message()).toBe('You received Machoke from Cynthia! What is happening to it?');
    expect(played).toEqual(['trade']);

    await wait(2000);
    expect(played.slice(1)).toEqual(['music:evolution', 'evo']);
    await wait(2000);
    expect(message()).toBe('Congratulations! Your Machoke evolved into Machamp.');
    expect(played.slice(3)).toEqual(['quiet', 'jLeg', 'cry', 'stamp']);
    expect(element.querySelector('.name')!.textContent).toBe('Machamp');
  });

  it('ends with the Pokémon received when it does not evolve', async () => {
    const { element, played, wait, message } = await setup({ ...SCENE, evolvedTo: null });
    await wait(11_000);
    expect(message()).toBe('You received Machoke from Cynthia!');
    expect(element.querySelector('.evolved, .stamp, .flash')).toBeNull();
    expect(element.querySelector('.name')!.textContent).toBe('Machoke');
    expect(played).toEqual(['trade']);
  });

  it('goes straight to the end without animations', async () => {
    const { message, played } = await setup(SCENE, { still: true });
    expect(message()).toBe('Congratulations! Your Machoke evolved into Machamp.');
    expect(played).toEqual(['jLeg', 'cry']);
  });

  it('can be left halfway, and its music with it', async () => {
    const { fixture, element, played, closed, wait } = await setup();
    await wait(7100);
    element.querySelector<HTMLButtonElement>('[data-testid="back"]')!.click();
    expect(closed).toHaveBeenCalledTimes(1);
    fixture.destroy();
    await wait(5000);
    expect(played).toEqual(['trade', 'music:evolution', 'evo', 'quiet']);
  });
});
