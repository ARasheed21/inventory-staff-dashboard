import { HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, input, signal } from '@angular/core';
import { form, FormField, FormRoot, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';

import { CustomerAccountError, Session } from '../../core/auth/session';

@Component({
  selector: 'app-login-page',
  imports: [FormField, FormRoot, MatButtonModule, MatFormFieldModule, MatInputModule],
  templateUrl: './login-page.html',
  styleUrl: './login-page.scss',
})
export class LoginPage {
  readonly #session = inject(Session);
  readonly #router = inject(Router);

  /** The page that asked for the login, from the address. */
  readonly returnUrl = input<string>();

  protected readonly message = signal(
    this.#session.ended() ? 'Your login has ended. Please log in again.' : '',
  );
  protected readonly loginForm = form(
    signal({ username: '', password: '' }),
    (path) => {
      required(path.username, { message: 'Enter your username' });
      required(path.password, { message: 'Enter your password' });
    },
    { submission: { action: () => this.#login() } },
  );

  constructor() {
    // Also when the login happened in another tab
    effect(() => {
      if (this.#session.status() === 'signed-in') {
        void this.#router.navigateByUrl(this.returnUrl() ?? '/', { replaceUrl: true });
      }
    });
  }

  async #login(): Promise<undefined> {
    this.message.set('');
    const { username, password } = this.loginForm().value();
    try {
      await this.#session.login(username.trim(), password);
    } catch (error) {
      this.message.set(describe(error));
      this.loginForm.password().value.set('');
      this.loginForm.password().reset();
    }
  }
}

function describe(error: unknown): string {
  if (error instanceof CustomerAccountError) {
    return 'This is a customer account. Please use the customer app.';
  }
  switch (error instanceof HttpErrorResponse ? error.status : undefined) {
    case 401:
      return 'The username or password is wrong.';
    case 429:
      return 'Too many failed attempts. Please wait a minute and try again.';
    case 0:
      return 'The server cannot be reached. Please check your connection and try again.';
    default:
      return 'Something went wrong on the server. Please try again.';
  }
}
