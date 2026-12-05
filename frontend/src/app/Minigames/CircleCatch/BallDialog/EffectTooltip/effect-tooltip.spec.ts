import { TestBed } from '@angular/core/testing';
import { DEFAULT_BALL } from '../../balls/ball-catalog';
import { ballEffects } from '../ball-effects';
import { EffectTooltipComponent, TooltipAnchor, TOOLTIP_WIDTH } from './effect-tooltip';

describe('EffectTooltipComponent', () => {
  async function place(anchor: TooltipAnchor) {
    const fixture = TestBed.createComponent(EffectTooltipComponent);
    fixture.componentRef.setInput('effect', ballEffects(DEFAULT_BALL.animation)[0]);
    fixture.componentRef.setInput('anchor', anchor);
    await fixture.whenStable();
    const { left, top, transform } = (fixture.nativeElement as HTMLElement).style;
    return { left, top, transform };
  }

  it('opens above its pill, centred on it', async () => {
    expect(await place({ left: 400, top: 500, width: 80, bottom: 520 })).toEqual({
      left: `${440 - TOOLTIP_WIDTH / 2}px`,
      top: '492px',
      transform: 'translateY(-100%)',
    });
  });

  it('opens below near the top, and stays inside the screen', async () => {
    expect(await place({ left: 0, top: 40, width: 60, bottom: 60 })).toEqual({
      left: '8px',
      top: '68px',
      transform: '',
    });
    const right = await place({ left: window.innerWidth - 20, top: 40, width: 20, bottom: 60 });
    expect(right.left).toBe(`${window.innerWidth - TOOLTIP_WIDTH - 8}px`);
  });
});
