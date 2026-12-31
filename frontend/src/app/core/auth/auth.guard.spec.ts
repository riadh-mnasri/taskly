import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { authGuard } from './auth.guard';
import { AuthService, WAKE_NOTICE_DELAY_MS } from './auth.service';

describe('authGuard', () => {
  function runGuard(authCheck: Promise<boolean>) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { ensureAuthChecked: () => authCheck } }
      ]
    });
    let result: unknown;
    const state = { url: '/kanban' } as RouterStateSnapshot;
    const outcome = TestBed.runInInjectionContext(() => authGuard({} as ActivatedRouteSnapshot, state));
    (outcome as Promise<unknown>).then(value => (result = value));
    return () => result;
  }

  it('lets an authenticated user through', fakeAsync(() => {
    const result = runGuard(Promise.resolve(true));
    tick();
    expect(result()).toBeTrue();
  }));

  it('shows the sign-in page instead of a blank one while the server is asleep', fakeAsync(() => {
    const result = runGuard(new Promise<boolean>(() => {}));
    tick(WAKE_NOTICE_DELAY_MS - 1);
    expect(result()).toBeUndefined();
    tick(1);
    expect((result() as UrlTree).toString()).toBe('/auth/sign-in?returnUrl=%2Fkanban');
  }));
});
