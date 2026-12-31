import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService, WAKE_NOTICE_DELAY_MS } from './auth.service';

export const authGuard: CanActivateFn = async (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  // A sleeping backend takes minutes to answer: do not leave a blank page
  // meanwhile, show the sign-in page, which reports the wake-up progress.
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const authenticated = await Promise.race([
    authService.ensureAuthChecked(),
    new Promise<boolean>(resolve => {
      timeout = setTimeout(() => resolve(false), WAKE_NOTICE_DELAY_MS);
    })
  ]);
  clearTimeout(timeout);

  return authenticated
    ? true
    : router.createUrlTree(['/auth/sign-in'], { queryParams: { returnUrl: state.url } });
};
