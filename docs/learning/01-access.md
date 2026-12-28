# Phase 1: what login and roles teach about Angular

Each part names the idea, the closest thing in the Flutter app, and the code to read.

## Components and templates

A component is a class with a template. `imports` lists the components that the template uses. `@if`, `@for` and
`@switch` are part of the template language.

- Smallest example: [`icon.ts`](../../src/app/shared/icon.ts). `input.required<string>()` is a value from the parent,
  like a constructor parameter of a widget.
- With its own template file: [`shell.ts`](../../src/app/core/layout/shell.ts) and
  [`shell.html`](../../src/app/core/layout/shell.html)

## Signals (Riverpod)

A signal holds a value and knows who reads it. Reading is a call: `user()`. When it changes, Angular updates only the
templates that read it.

| Angular             | Meaning                           | Riverpod                     |
| ------------------- | --------------------------------- | ---------------------------- |
| `signal(x)`         | A value that can change           | `Notifier` state             |
| `computed(() => …)` | A value made from others, kept    | `Provider` that uses `watch` |
| `effect(() => …)`   | Do something when a value changes | `ref.listen`                 |

- [`session.ts`](../../src/app/core/auth/session.ts) keeps its signals private and shows them with `asReadonly()`, so
  that only it can change who is logged in.
- In [`shell.ts`](../../src/app/core/layout/shell.ts), `menu` is `computed` from the user. The `effect` opens the login
  page when the login ends, wherever that happened.

Rule of thumb: if you can write it as `computed`, do not write an `effect`.

## Dependency injection (get_it)

`@Injectable({ providedIn: 'root' })` makes one shared object, and `inject(Session)` gets it. `inject` only works while
Angular creates something or runs a guard or an interceptor, not in a click handler. That is why it is called at the top.

Tests replace a service with `{ provide: Session, useValue: … }`, see
[`auth.interceptor.spec.ts`](../../src/app/core/auth/auth.interceptor.spec.ts).

## Routes and guards (go_router)

- [`app.routes.ts`](../../src/app/app.routes.ts): `loadChildren` loads the code of a feature when it is first opened.
- [`guards.ts`](../../src/app/core/auth/guards.ts): a guard answers `true` or says where to go instead, like `redirect`
  in go_router. `staffGuard` waits until the session is known.
- A guard only hides pages. Whoever wants can call the API directly, so the server decides what is allowed.
- With `withComponentInputBinding()`, `?returnUrl=/stock` arrives in the `returnUrl` input of
  [`login-page.ts`](../../src/app/features/auth/login-page.ts).

## Interceptors (Dio interceptor)

[`auth.interceptor.ts`](../../src/app/core/auth/auth.interceptor.ts) is one function around every request. It adds the
token, and after a 401 it renews the token and repeats the request once.

`HttpClient` answers with an RxJS `Observable`. Two operators do the work here: `catchError` handles a failure, and
`switchMap` continues with another request. Phase 3 has more RxJS.

## Signal Forms

In [`login-page.ts`](../../src/app/features/auth/login-page.ts), `form()` takes a signal with the values and the rules
for them. The template connects an input with `[formField]="loginForm.username"`, and `[formRoot]` runs the
`submission` only when all rules are met.

Older tutorials show `FormGroup` and `formControlName`. That is the previous way, which you will still meet in jobs.

## Try it

1. Add a "Reports" entry for admins to `MENU` in [`navigation.ts`](../../src/app/core/layout/navigation.ts), and a
   route. Which test fails first?
2. Open the app in two tabs and log out in one. Follow what happens from
   [`stored-login.ts`](../../src/app/core/auth/stored-login.ts) to the login page.
3. Make the user name in the shell a `computed` in capital letters.
