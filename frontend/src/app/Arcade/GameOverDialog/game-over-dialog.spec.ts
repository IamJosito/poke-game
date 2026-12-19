import { TestBed } from '@angular/core/testing';
import { GameSummary } from '../../models/arcade.model';
import { FeedbackService } from '../../shared/Feedback/feedback.service';
import { SoundService } from '../../sound/sound.service';
import { snapshotHtml } from '../../testing/html';
import { GameOverDialogComponent } from './game-over-dialog';

describe('GameOverDialogComponent', () => {
  async function setup(loggedIn: boolean, summary: Partial<GameSummary> = {}) {
    const fixture = TestBed.createComponent(GameOverDialogComponent);
    fixture.componentRef.setInput('summary', {
      captures: 2,
      earned: 100,
      cap: 500,
      position: null,
      personalBest: null,
      newRecord: false,
      ...summary,
    });
    fixture.componentRef.setInput('game', 'memory');
    fixture.componentRef.setInput('pokemonName', 'Pikachu');
    fixture.componentRef.setInput('loggedIn', loggedIn);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('gives a visitor no record nor place, and asks them to log in', async () => {
    const { element } = await setup(false, { personalBest: 3, position: 1, newRecord: true });

    expect(element.querySelector('[data-record]')).toBeNull();
    expect(element.querySelector('[data-position]')).toBeNull();
    expect(element.querySelector('[data-new-record]')).toBeNull();
    expect(element.querySelector('[data-login-note]')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it.each([
    [true, 1],
    [false, 0],
  ])('celebrates a new record only with an account (%s)', async (loggedIn, times) => {
    const sound = vi.spyOn(TestBed.inject(SoundService), 'play');
    const pop = vi.spyOn(TestBed.inject(FeedbackService), 'pop');
    const { element } = await setup(loggedIn, { personalBest: 3, newRecord: true });

    expect(sound).toHaveBeenCalledTimes(times);
    expect(pop).toHaveBeenCalledTimes(times);
    expect(element.querySelector('[data-new-record]') !== null).toBe(loggedIn);
  });

  it('leaves out what the server has not said', async () => {
    const { element } = await setup(true);

    expect(element.querySelector('[data-record]')).toBeNull();
    expect(element.querySelector('[data-position]')).toBeNull();
    expect(element.querySelector('[data-earned]')!.textContent).toContain('₽100 of ₽500');
  });

  it('closes with Escape', async () => {
    const { fixture, element } = await setup(true);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    element.querySelector('dialog')!.dispatchEvent(new Event('cancel'));

    expect(closed).toHaveBeenCalled();
  });
});
