import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  // Firebase restores the persisted session asynchronously — waiting avoids
  // bouncing an already-signed-in admin back to the login screen on refresh.
  if (await auth.waitForAuth()) return true;

  router.navigate(['/admin/login']);
  return false;
};
