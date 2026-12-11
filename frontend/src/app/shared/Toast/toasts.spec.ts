import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { TOAST_DURATION_MS, ToastService } from './toast.service';
import { ToastsComponent } from './toasts';

describe('ToastsComponent', () => {
  afterEach(() => vi.useRealTimers());

  async function setup() {
    const fixture = TestBed.createComponent(ToastsComponent);
    const service = TestBed.inject(ToastService);
    const element = fixture.nativeElement as HTMLElement;
    const toasts = () => [...element.querySelectorAll<HTMLButtonElement>('[data-toast]')];
    await fixture.whenStable();
    return { fixture, service, element, toasts };
  }

  it('shows a green notice when it went well and a red one when it failed', async () => {
    const { fixture, service, element, toasts } = await setup();

    service.success('misty is now TESTER');
    service.error('oak is an admin: their role cannot be changed');
    await fixture.whenStable();

    expect(toasts().map((toast) => toast.dataset['toast'])).toEqual(['ok', 'error']);
    expect(toasts()[1].classList).toContain('toast--error');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('closes a notice when it is pressed', async () => {
    const { fixture, service, toasts } = await setup();
    service.success('Done once');
    service.success('Done twice');
    await fixture.whenStable();

    toasts()[0].click();
    await fixture.whenStable();

    expect(toasts().map((toast) => toast.textContent)).toEqual([
      expect.stringContaining('Done twice'),
    ]);
  });

  it('closes a notice on its own once its bar runs out', async () => {
    const { fixture, service, toasts } = await setup();
    vi.useFakeTimers();
    service.error('Failed');

    vi.advanceTimersByTime(TOAST_DURATION_MS - 1);
    expect(service.toasts()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    vi.useRealTimers();
    await fixture.whenStable();

    expect(toasts()).toHaveLength(0);
  });
});
