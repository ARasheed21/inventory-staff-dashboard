import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideBrowserGlobalErrorListeners,
  provideEnvironmentInitializer,
} from '@angular/core';
import {
  provideRouter,
  TitleStrategy,
  withComponentInputBinding,
  withRouterConfig,
} from '@angular/router';

import { provideApiConfiguration } from './api/api-configuration';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { Session } from './core/auth/session';
import { PageTitle } from './core/layout/page-title';

/** Replaced by the build. See `define` in angular.json, and scripts/release.mjs for a real server. */
declare const API_URL: string;

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      // "No access" keeps the address that was opened, so it has to be there before the guards run
      withRouterConfig({
        urlUpdateStrategy: 'eager',
        // After "Cancel" to a question about unsaved changes, the history is as it was before the back button
        canceledNavigationResolution: 'computed',
      }),
    ),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideApiConfiguration(API_URL),
    provideEnvironmentInitializer(() => void inject(Session).start()),
    { provide: TitleStrategy, useClass: PageTitle },
  ],
};
