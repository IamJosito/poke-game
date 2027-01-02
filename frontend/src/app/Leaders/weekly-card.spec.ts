import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { snapshotHtml } from '../testing/html';
import { weeklyOf } from '../testing/gyms';
import { WeeklyCardComponent } from './weekly-card';

describe('WeeklyCardComponent', () => {
  async function setup(won: boolean, phone: boolean) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(WeeklyCardComponent);
    fixture.componentRef.setInput('challenge', weeklyOf({ won }));
    fixture.componentRef.setInput('phone', phone);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const text = (selector: string) =>
      element.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    return { element, text };
  }

  it.each([
    [false, 'Misty has a new team this week. Beat them to get 1 token.'],
    [true, 'The next challenge arrives on Monday.'],
  ])('tells it on a wide screen, won: %s', async (won, told) => {
    const { element, text } = await setup(won, false);

    expect(text('[data-text]')).toBe(told);
    expect(text('.pg-tag')).toBe(won ? 'Won this week' : '1 shiny token');
    expect(!!element.querySelector('[data-challenge]')).toBe(!won);
    expect(!!element.querySelector('button:disabled')).toBe(won);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it.each([
    [false, 'Misty, with a new team.'],
    [true, 'The next challenge arrives on Monday.'],
  ])('tells it in fewer words on phones, won: %s', async (won, told) => {
    const { element, text } = await setup(won, true);

    expect(text('[data-text]')).toBe(told);
    expect(text('.pg-tag')).toBe(won ? undefined : '1 token');
    expect(element.querySelector('app-pg-icon')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('leads to choose the team', async () => {
    const { element } = await setup(false, false);

    expect(element.querySelector('[data-challenge]')!.getAttribute('href')).toBe(
      '/leaders/challenge/team',
    );
  });
});
