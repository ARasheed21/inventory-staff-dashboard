import { DestroyRef, DOCUMENT, effect, inject, Injectable, Injector } from '@angular/core';
import type { MatDialogRef } from '@angular/material/dialog';
import { CanDeactivateFn } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import type { ConfirmDialog, Question } from '../shared/confirm-dialog';
import { Session } from './auth/session';

/** Says what would be lost by leaving now, or null. */
type Loss = () => string | null;

/** Asks before somebody leaves a page, logs out or closes the tab, when that would lose something. */
@Injectable({ providedIn: 'root' })
export class UnsavedChanges {
  readonly #session = inject(Session);
  readonly #injector = inject(Injector);
  readonly #losses = new Set<Loss>();
  #question?: MatDialogRef<ConfirmDialog, boolean>;

  constructor() {
    const window = inject(DOCUMENT).defaultView!;
    const listener = (event: Event) => {
      if (this.#texts().length) {
        event.preventDefault();
      }
    };
    window.addEventListener('beforeunload', listener);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('beforeunload', listener));
    // The login can end while the question is open
    effect(() => {
      if (this.#session.status() !== 'signed-in') {
        this.#question?.close(false);
      }
    });
  }

  /** Watches a component until `destroyRef` says that it is gone. */
  watch(destroyRef: DestroyRef, loss: Loss): void {
    this.#losses.add(loss);
    destroyRef.onDestroy(() => this.#losses.delete(loss));
  }

  async mayLeave(): Promise<boolean> {
    const texts = this.#texts();
    // Without a login, the shell leads to the login page, and nothing could be saved anyway
    if (!texts.length || this.#session.status() !== 'signed-in') {
      return true;
    }
    // Loaded when needed. The shell uses this service, so the dialog would slow down every first visit
    const [{ MatDialog }, { ConfirmDialog }] = await Promise.all([
      import('@angular/material/dialog'),
      import('../shared/confirm-dialog'),
    ]);
    if (this.#session.status() !== 'signed-in') {
      return true;
    }
    this.#question?.close(false);
    const data: Question = {
      title: 'Leave this page?',
      text: texts.join(' '),
      action: 'Leave',
    };
    this.#question = this.#injector.get(MatDialog).open(ConfirmDialog, { data });
    return (await firstValueFrom(this.#question.afterClosed())) === true;
  }

  #texts(): string[] {
    return [...this.#losses].map((loss) => loss()).filter((text) => text !== null);
  }
}

/** For the routes of pages that can lose something. */
export const unsavedChangesGuard: CanDeactivateFn<unknown> = () =>
  inject(UnsavedChanges).mayLeave();
