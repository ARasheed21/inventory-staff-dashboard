import { inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { filter, map, take } from 'rxjs';

import { Session } from './session';
import { StaffRole, StaffUser } from './staff-user';

/** The user, or null, once it is known. Pages wait for it, also while the server is unreachable. */
function knownUser() {
  const session = inject(Session);
  return toObservable(session.status).pipe(
    filter((status) => status === 'signed-in' || status === 'signed-out'),
    take(1),
    map((): StaffUser | null => session.user()),
  );
}

/** Sends everybody else to the login page, which leads back to the address they wanted. */
export const staffGuard: CanActivateFn = (_, state) => {
  const router = inject(Router);
  return knownUser().pipe(
    map(
      (user) =>
        !!user ||
        router.createUrlTree(['/login'], {
          queryParams: state.url === '/' ? {} : { returnUrl: state.url },
        }),
    ),
  );
};

/** Shows "no access" to other roles and keeps the address. The server checks every request as well. */
export function roleGuard(...roles: readonly StaffRole[]): CanActivateFn {
  return () => {
    const user = inject(Session).user();
    const router = inject(Router);
    return (
      (!!user && roles.includes(user.role)) ||
      new RedirectCommand(router.parseUrl('/no-access'), { skipLocationChange: true })
    );
  };
}

/** Whoever is logged in does not need the login page. */
export const guestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return knownUser().pipe(map((user) => !user || router.createUrlTree(['/'])));
};
