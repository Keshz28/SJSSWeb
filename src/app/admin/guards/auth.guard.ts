import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  // The session lives in an httpOnly cookie, so ask the server before deciding.
  if (await auth.waitForAuth()) return true;

  return router.createUrlTree(['/admin/login']);
};
