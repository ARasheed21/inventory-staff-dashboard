import { Location } from '@angular/common';
import { Component, computed, effect, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatListModule } from '@angular/material/list';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { Icon } from '../../shared/icon';
import { Session } from '../auth/session';
import { StaffRole } from '../auth/staff-user';
import { UnsavedChanges } from '../unsaved-changes';
import { menuFor } from './navigation';

const ROLE_NAMES: Record<StaffRole, string> = { ADMIN: 'Admin', WAREHOUSE: 'Warehouse' };

/** The frame around every page: who is logged in, their menu, and the way out. */
@Component({
  selector: 'app-shell',
  imports: [
    Icon,
    MatButtonModule,
    MatListModule,
    MatToolbarModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
  ],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  readonly #session = inject(Session);
  readonly #router = inject(Router);
  readonly #location = inject(Location);
  readonly #unsavedChanges = inject(UnsavedChanges);
  #loggedOutHere = false;

  protected readonly user = this.#session.user;
  protected readonly roleName = computed(() => {
    const user = this.user();
    return user ? ROLE_NAMES[user.role] : '';
  });
  protected readonly menu = computed(() => {
    const user = this.user();
    return user ? menuFor(user.role) : [];
  });

  constructor() {
    // A login can end at any time: here, in another tab, or on the server
    effect(() => {
      if (this.#session.status() === 'signed-out') {
        // The address in the browser: "no access" is shown without changing it
        const returnUrl = this.#loggedOutHere ? undefined : this.#location.path();
        void this.#router.navigate(['/login'], { queryParams: { returnUrl } });
      }
    });
  }

  protected async logout(): Promise<void> {
    if (!(await this.#unsavedChanges.mayLeave())) {
      return;
    }
    this.#loggedOutHere = true;
    await this.#session.logout();
  }
}
