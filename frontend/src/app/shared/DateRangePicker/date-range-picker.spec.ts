import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { DateRangePickerComponent } from './date-range-picker';

describe('DateRangePickerComponent', () => {
  async function setup(from: string | null = null, to: string | null = null) {
    const fixture = TestBed.createComponent(DateRangePickerComponent);
    fixture.componentRef.setInput('from', from);
    fixture.componentRef.setInput('to', to);
    const changed = vi.fn();
    fixture.componentInstance.rangeChange.subscribe(changed);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const click = async (selector: string) => {
      element.querySelector<HTMLElement>(selector)!.click();
      await fixture.whenStable();
    };
    const month = () => element.querySelector('[data-month]')!.textContent!.trim();
    return { element, click, changed, month };
  }

  it('shows the month of the start with the period marked', async () => {
    const { element, month } = await setup('2026-02-10', '2026-02-12');

    expect(month()).toBe('February 2026');
    expect(element.querySelectorAll('[data-day]')).toHaveLength(28);
    expect(element.querySelectorAll('[aria-pressed="true"]')).toHaveLength(2);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('moves between months', async () => {
    const { click, month } = await setup('2026-01-05');

    await click('[data-previous]');
    expect(month()).toBe('December 2025');
    await click('[data-next]');
    await click('[data-next]');
    expect(month()).toBe('February 2026');
  });

  it.each([
    [null, null, '2026-03-10', { from: '2026-03-10', to: null }],
    ['2026-03-05', null, '2026-03-10', { from: '2026-03-05', to: '2026-03-10' }],
    ['2026-03-05', null, '2026-03-05', { from: '2026-03-05', to: '2026-03-05' }],
    ['2026-03-15', null, '2026-03-10', { from: '2026-03-10', to: null }],
    ['2026-03-01', '2026-03-05', '2026-03-10', { from: '2026-03-10', to: null }],
  ])('from %s to %s, pressing %s gives %o', async (from, to, day, range) => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-03-01T12:00:00Z'));
    const { click, changed } = await setup(from, to);

    await click(`[data-day="${day}"]`);

    expect(changed).toHaveBeenCalledWith(range);
    vi.restoreAllMocks();
  });
});
