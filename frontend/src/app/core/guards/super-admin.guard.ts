import { inject } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import { AuthService } from '../service/auth.service';
import { map, catchError } from 'rxjs/operators';
import { of } from 'rxjs';

export const superAdminGuard: CanActivateFn = (
  route: ActivatedRouteSnapshot,
  state: RouterStateSnapshot
) => {
  const router = inject(Router);
  const auth = inject(AuthService);

  if (!auth.authorized()) {
    return router.createUrlTree(['login']);
  }

  if (auth.isSuperAdmin()) {
    return true;
  }

  return auth.refreshUserRole().pipe(
    map(() => {
      if (auth.isSuperAdmin()) {
        return true;
      }
      return router.createUrlTree(['dashboard/home']);
    }),
    catchError(() => of(router.createUrlTree(['dashboard/home'])))
  );
};
