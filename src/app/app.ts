import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterOutlet } from '@angular/router';

import { Session } from './core/auth/session';

@Component({
  selector: 'app-root',
  imports: [MatButtonModule, MatProgressBarModule, RouterOutlet],
  template: `
    @switch (status()) {
      @case ('starting') {
        <mat-progress-bar mode="indeterminate" aria-label="Loading" />
      }
      @case ('unreachable') {
        <main class="notice" role="alert">
          <h1>The server cannot be reached</h1>
          <p>You are still logged in. Check your connection and try again.</p>
          <button matButton="filled" type="button" (click)="tryAgain()">Try again</button>
        </main>
      }
    }
    <div [hidden]="!known()"><router-outlet /></div>
  `,
  styles: `
    .notice {
      max-width: 480px;
      margin: 20dvh auto 0;
      padding: var(--spacing-md);
      text-align: center;
    }
  `,
})
export class App {
  readonly #session = inject(Session);

  protected readonly status = this.#session.status;
  protected readonly known = computed(() => ['signed-in', 'signed-out'].includes(this.status()));

  protected tryAgain(): void {
    void this.#session.start();
  }
}
