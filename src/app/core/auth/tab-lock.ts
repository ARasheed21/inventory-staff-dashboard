import { DOCUMENT, inject, Injectable } from '@angular/core';

/** Lets one tab after another do something that must not happen in two tabs at once. */
@Injectable({ providedIn: 'root' })
export class TabLock {
  // Missing on a plain http address other than localhost
  readonly #locks = inject(DOCUMENT).defaultView?.navigator.locks as LockManager | undefined;

  run<T>(name: string, task: () => Promise<T>): Promise<T> {
    return this.#locks ? (this.#locks.request(name, task) as Promise<T>) : task();
  }
}
