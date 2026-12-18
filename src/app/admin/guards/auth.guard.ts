import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  // The session lives in an httpOnly cookie, so ask the server before deciding.
  if (!(await auth.waitForAuth())) return router.createUrlTree(['/admin/login']);

  // Until the authenticator app is set up, Security is the only page (the API
  // refuses everything else anyway; this just takes the admin straight there).
  if (!auth.user()?.twoFactor && !state.url.startsWith('/admin/security')) return router.createUrlTree(['/admin/security']);
  return true;
};
