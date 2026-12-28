import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';

import { ApiConfiguration } from '../../api/api-configuration';
import { login } from '../../api/fn/authentication/login';
import { logout } from '../../api/fn/authentication/logout';
import { refresh } from '../../api/fn/authentication/refresh';
import { Session } from './session';

const WITHOUT_TOKEN: readonly string[] = [login.PATH, refresh.PATH, logout.PATH];

/** Every tab waits for a renewal, so one that hangs must not block them for long. */
const LOGIN_TIMEOUT_MS = 15_000;

/** Adds the access token to API requests. After a 401 it renews the token and repeats the request once. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const apiUrl = inject(ApiConfiguration).rootUrl;
  if (!request.url.startsWith(`${apiUrl}/`)) {
    return next(request);
  }
  if (WITHOUT_TOKEN.includes(request.url.slice(apiUrl.length))) {
    return next(request.clone({ timeout: LOGIN_TIMEOUT_MS }));
  }

  const session = inject(Session);
  const loginNumber = session.loginNumber();
  const usedToken = session.accessToken();
  return next(sign(request, usedToken)).pipe(
    catchError((error: unknown) => {
      const isSameLogin = () => session.loginNumber() === loginNumber;
      if (!(error instanceof HttpErrorResponse && error.status === 401) || !isSameLogin()) {
        return throwError(() => error);
      }
      const current = session.accessToken();
      const freshToken =
        current && current !== usedToken ? Promise.resolve(current) : session.renew();
      return from(freshToken).pipe(
        switchMap((token) =>
          token && isSameLogin() ? next(sign(request, token)) : throwError(() => error),
        ),
      );
    }),
  );
};

function sign(request: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  return token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;
}
