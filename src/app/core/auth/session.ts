import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';

import { Api } from '../../api/api';
import { login } from '../../api/fn/authentication/login';
import { logout } from '../../api/fn/authentication/logout';
import { me } from '../../api/fn/authentication/me';
import { refresh } from '../../api/fn/authentication/refresh';
import { StaffUser, toStaffUser } from './staff-user';
import { StoredLogin } from './stored-login';
import { TabLock } from './tab-lock';

/** `unreachable`: there is a stored login, but the server could not be asked about it. */
export type SessionStatus = 'starting' | 'unreachable' | 'signed-out' | 'signed-in';

/** The credentials are right, but the account is a customer's. */
export class CustomerAccountError extends Error {}

/** Knows who is logged in. The only place that holds tokens. */
@Injectable({ providedIn: 'root' })
export class Session {
  readonly #api = inject(Api);
  readonly #stored = inject(StoredLogin);
  readonly #lock = inject(TabLock);

  readonly #status = signal<SessionStatus>('starting');
  readonly #user = signal<StaffUser | null>(null);
  readonly #accessToken = signal<string | null>(null);
  readonly #loginNumber = signal(0);
  readonly #ended = signal(false);

  readonly status = this.#status.asReadonly();
  readonly user = this.#user.asReadonly();
  readonly accessToken = this.#accessToken.asReadonly();
  /** Changes when a login is over, so that late work of that login can be recognized. */
  readonly loginNumber = this.#loginNumber.asReadonly();
  /** True after a login that the server ended, until the next one. */
  readonly ended = this.#ended.asReadonly();

  #renewal: Promise<string | null> | null = null;

  constructor() {
    this.#stored.onChangeInOtherTab((stored) => {
      const user = this.#user();
      if (user && stored?.userId === user.id) {
        return; // only renewed
      }
      if (user || !stored) {
        this.#signOut();
      }
      if (stored) {
        void this.start();
      }
    });
  }

  /** Continues the stored login. Call it again to try again when the server was unreachable. */
  async start(): Promise<void> {
    if (!this.#stored.read()) {
      this.#status.set('signed-out');
      return;
    }
    this.#status.set('starting');
    const loginNumber = this.#loginNumber();
    try {
      if (!(await this.renew())) {
        return;
      }
      const user = toStaffUser(await this.#api.invoke(me));
      if (loginNumber !== this.#loginNumber()) {
        return;
      }
      if (user) {
        this.#signIn(user);
      } else {
        await this.logout();
      }
    } catch {
      if (loginNumber === this.#loginNumber()) {
        this.#status.set('unreachable');
      }
    }
  }

  /** Throws a `CustomerAccountError`, or the error of the request. */
  async login(username: string, password: string): Promise<void> {
    const tokens = await this.#api.invoke(login, { body: { username, password } });
    this.#accessToken.set(tokens.accessToken);
    try {
      const user = toStaffUser(await this.#api.invoke(me));
      if (!user) {
        throw new CustomerAccountError();
      }
      this.#stored.save({ userId: user.id, refreshToken: tokens.refreshToken });
      this.#signIn(user);
    } catch (error) {
      this.#signOut();
      await this.#endOnServer(tokens.refreshToken);
      throw error;
    }
  }

  /**
   * Gets a new access token, or null when the login is over. Everybody who asks at the same time gets the same
   * answer, because a refresh token works only once. Throws when the server cannot be asked.
   */
  renew(): Promise<string | null> {
    this.#renewal ??= this.#lock
      .run('inventory-staff.renew', () => this.#renewNow())
      .finally(() => (this.#renewal = null));
    return this.#renewal;
  }

  async logout(): Promise<void> {
    const stored = this.#stored.read();
    this.#stored.clear();
    this.#signOut();
    if (stored) {
      await this.#endOnServer(stored.refreshToken);
    }
  }

  async #renewNow(): Promise<string | null> {
    // Read here, inside the lock: another tab may have renewed it a moment ago
    const stored = this.#stored.read();
    const user = this.#user();
    if (!stored || (user && user.id !== stored.userId)) {
      this.#signOut();
      return null;
    }
    // False after a logout, and when another tab had just renewed it: its write can become visible here late
    const isStillStored = () => this.#stored.read()?.refreshToken === stored.refreshToken;
    try {
      const tokens = await this.#api.invoke(refresh, {
        body: { refreshToken: stored.refreshToken },
      });
      if (!isStillStored()) {
        return this.#renewNow();
      }
      this.#stored.save({ userId: stored.userId, refreshToken: tokens.refreshToken });
      this.#accessToken.set(tokens.accessToken);
      return tokens.accessToken;
    } catch (error) {
      if (!(error instanceof HttpErrorResponse && [400, 401].includes(error.status))) {
        throw error;
      }
      if (!isStillStored()) {
        return this.#renewNow();
      }
      this.#stored.clear();
      this.#signOut();
      this.#ended.set(true);
      return null;
    }
  }

  #signIn(user: StaffUser): void {
    this.#user.set(user);
    this.#ended.set(false);
    this.#status.set('signed-in');
  }

  #signOut(): void {
    this.#loginNumber.update((number) => number + 1);
    this.#accessToken.set(null);
    this.#user.set(null);
    this.#ended.set(false);
    this.#status.set('signed-out');
  }

  /** Best effort: without an answer, the login ends by itself when its refresh token expires. */
  async #endOnServer(refreshToken: string): Promise<void> {
    try {
      await this.#api.invoke(logout, { body: { refreshToken } });
    } catch {
      // Nothing that the user could do about it
    }
  }
}
