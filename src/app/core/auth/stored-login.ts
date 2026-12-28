import { DestroyRef, DOCUMENT, inject, Injectable } from '@angular/core';

/** What stays in the browser between visits. The access token is not part of it. */
export interface Login {
  readonly userId: string;
  readonly refreshToken: string;
}

const KEY = 'inventory-staff.login';

/** The login in `localStorage`, which all tabs of the browser share. */
@Injectable({ providedIn: 'root' })
export class StoredLogin {
  readonly #window = inject(DOCUMENT).defaultView!;
  readonly #destroyRef = inject(DestroyRef);

  read(): Login | null {
    return parse(this.#window.localStorage.getItem(KEY));
  }

  save(login: Login): void {
    this.#window.localStorage.setItem(KEY, JSON.stringify(login));
  }

  clear(): void {
    this.#window.localStorage.removeItem(KEY);
  }

  /** Calls back when another tab changes the login. The browser does not report changes of this tab. */
  onChangeInOtherTab(callback: (login: Login | null) => void): void {
    const listener = (event: StorageEvent) => {
      // The key is null when the whole storage was cleared
      if (event.key === KEY || event.key === null) {
        callback(this.read());
      }
    };
    this.#window.addEventListener('storage', listener);
    this.#destroyRef.onDestroy(() => this.#window.removeEventListener('storage', listener));
  }
}

function parse(value: string | null): Login | null {
  try {
    const login = JSON.parse(value ?? 'null') as Partial<Login> | null;
    return typeof login?.userId === 'string' && typeof login.refreshToken === 'string'
      ? { userId: login.userId, refreshToken: login.refreshToken }
      : null;
  } catch {
    return null;
  }
}
