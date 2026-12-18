import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { canLeaveGuard } from './can-leave.guard';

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
