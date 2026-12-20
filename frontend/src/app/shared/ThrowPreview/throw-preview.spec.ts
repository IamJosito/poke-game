import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BALLS } from '../../Minigames/CircleCatch/balls/ball-catalog';
import { CaptureAnimator } from '../../Minigames/CircleCatch/capture-animator';
import { SoundService } from '../../sound/sound.service';
import { snapshotHtml } from '../../testing/html';
import { settle } from '../../testing/inventory';
import { ThrowPreviewComponent } from './throw-preview';

@Component({
  imports: [ThrowPreviewComponent],
  template: '<app-throw-preview [ball]="ball()" [effect]="effect()" [replay]="replay()" />',
})
class HostComponent {
  readonly ball = signal(BALLS[0]);
  readonly effect = signal(BALLS[3]);
  readonly replay = signal(0);
}

describe('ThrowPreviewComponent', () => {
  function setup() {
    const move = () => vi.fn(() => Promise.resolve());
    const animator = {
      offset: vi.fn(() => ({ x: 0, y: -200 })),
      fly: vi.fn((..._: unknown[]) => Promise.resolve()),
      absorb: move(),
      celebrate: move(),
      reset: vi.fn(),
      clear: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: CaptureAnimator, useValue: animator }],
    });
    const play = vi.spyOn(TestBed.inject(SoundService), 'play').mockImplementation(() => {});
    const fixture = TestBed.createComponent(HostComponent);
    return { fixture, animator, play };
  }

  it('throws the ball with the effect, and again when it changes', async () => {
    const { fixture, animator, play } = setup();
    TestBed.tick();
    await settle();

    expect(snapshotHtml(fixture.nativeElement)).toMatchSnapshot();
    expect(animator.fly).toHaveBeenCalledTimes(1);
    // The effect of the Master Ball in the colours of the Poké Ball
    expect(animator.fly.mock.calls[0][1]).toMatchObject({
      flight: 'corkscrew',
      colors: BALLS[0].animation.colors,
    });
    expect(animator.absorb).toHaveBeenCalled();
    expect(animator.celebrate).toHaveBeenCalled();
    expect(play).toHaveBeenCalledWith('throw');

    fixture.componentInstance.replay.set(1);
    TestBed.tick();
    await settle();
    expect(animator.fly).toHaveBeenCalledTimes(2);

    fixture.componentInstance.effect.set(BALLS[1]);
    TestBed.tick();
    await settle();
    expect(animator.fly).toHaveBeenCalledTimes(3);
    expect(animator.reset).toHaveBeenCalledTimes(3);
  });

  it('stops a throw that a newer one replaced, and clears its particles when it goes', async () => {
    const { fixture, animator } = setup();
    let land!: () => void;
    animator.fly.mockImplementationOnce(() => new Promise<void>((resolve) => (land = resolve)));
    TestBed.tick();
    await settle();

    fixture.componentInstance.replay.set(1);
    TestBed.tick();
    await settle();
    land();
    await settle();
    // Only the second throw went on to absorb the Pokémon
    expect(animator.absorb).toHaveBeenCalledTimes(1);

    fixture.destroy();
    expect(animator.clear).toHaveBeenCalled();
  });
});
