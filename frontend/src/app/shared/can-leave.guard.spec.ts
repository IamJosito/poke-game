import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { canLeaveGuard, PageLeaveService } from './can-leave.guard';

describe('canLeaveGuard', () => {
  const run = (canLeave: () => boolean | Promise<boolean>) =>
    TestBed.runInInjectionContext(() =>
      canLeaveGuard(
        { canLeave },
        {} as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
        {} as RouterStateSnapshot,
      ),
    );

  it('leaves or stays as the page says, also when it has to wait for an answer', async () => {
    expect(run(() => true)).toBe(true);
    expect(run(() => false)).toBe(false);
    expect(await run(() => Promise.resolve(false))).toBe(false);
  });
});

describe('PageLeaveService', () => {
  it('goes on only once the page on screen lets the player leave', async () => {
    const service = TestBed.inject(PageLeaveService);
    const go = vi.fn();
    let answer: boolean | Promise<boolean> = false;

    service.leave(go);
    const unregister = service.register({ canLeave: () => answer });
    service.leave(go);
    answer = Promise.resolve(false);
    service.leave(go);
    await answer;
    answer = Promise.resolve(true);
    service.leave(go);
    await answer;
    answer = false;
    unregister();
    service.leave(go);

    // What is over the page is asked instead of it, until it is gone
    const page = service.register({ canLeave: () => false });
    service.register({ canLeave: () => true })();
    service.leave(go);
    page();

    // Before registering, once the player agreed and after leaving the screen
    expect(go).toHaveBeenCalledTimes(3);
  });
});
