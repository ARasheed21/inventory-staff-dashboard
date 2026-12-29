# Inventory Staff Dashboard

The web app for the warehouse workers and admins of the
[Inventory Management System](https://github.com/ARasheed21/Inventory-Management-System). Customers use the
[Flutter app](https://github.com/ARasheed21/inventory-order-client).

Built with Angular 22: signals, Signal Forms, Angular Material, Vitest and Playwright.

## What it does

| Phase | Pages                                                       | State |
| ----- | ----------------------------------------------------------- | ----- |
| 1     | Log in, stay logged in, menu by role, log out               | Built |
| 2     | Order queue, pack an order, mark it as shipped or delivered | Built |
| 3     | Paid orders arrive without a reload                         | Built |
| 4     | Products, photos and stock                                  | Built |
| 5     | All orders and their history                                | Built |

## Run it

You need Node 22.22.3 or newer (22 or 24), Java 21 and Maven.

```sh
# 1. The backend, in a clone of its repository: in-memory database with demo accounts
mvn spring-boot:run "-Dspring-boot.run.profiles=dev,local"

# 2. This app
git clone --recurse-submodules https://github.com/ARasheed21/inventory-staff-dashboard
cd inventory-staff-dashboard
npm install
npm start
```

Open http://localhost:3000 and log in as `warehouse` / `warehouse` or `admin` / `admin`. The port matters: the
backend allows only this one.

## Commands

| Command                 | What it does                                                          |
| ----------------------- | --------------------------------------------------------------------- |
| `npm test`              | Unit and page tests                                                   |
| `npm run e2e`           | Journeys in a browser. Needs the backend, started fresh as above      |
| `npm run build:release` | The app for a real server, see below                                  |
| `npm run lint`          | ESLint, including the rule that features do not use each other        |
| `npm run format`        | Prettier                                                              |
| `npm run api`           | Generates `src/app/api` again after the `contracts` submodule changed |

The first `npm run e2e` needs `npx playwright install chromium`.

## How it is organized

```text
src/app/
  api/        generated from the contract, never edited by hand
  core/       login, guards, interceptor, live connection, menu, error messages
  shared/     small components that every feature may use
  features/   one folder per part of the app, loaded when it is opened
contracts/    the shared API contract, a Git submodule
e2e/          journeys against the real backend
docs/learning what each phase teaches about Angular
```

## How packing works

- The queue lists paid orders, oldest first. The list, the page and the open order are in the address.
- "Mark as shipped" needs every product ticked. The ticks stay on that screen and are not saved.
- A new status is shown only after the server confirmed it. If a colleague was first, the page says so and loads the
  order again.

There are no paid orders after a fresh start. Pay for one in the customer app, or run `npm run e2e`, which leaves some
behind.

## How the live queue works

- While the queue is open, the app is connected to the backend over a WebSocket and hears which order was paid,
  cancelled, shipped or delivered.
- A message is only a hint: the page loads its data again. It also does so after every connect, because messages from
  before are not repeated.
- Without a connection, the page says so, loads every 30 seconds and keeps trying to connect. Heartbeats from the
  server show that a silent connection is still alive.
- When the server refuses the access token, `Session` renews it before the next attempt.

## How products and stock work

- "Free" is what a customer can still order: the units on the shelf without those that unpaid orders hold.
- A product is low when its free units are at the limit or below. The limit is 10 until you change it on the stock page,
  and each browser keeps its own.
- Every order changes the version of its products, so a save can be refused while you type. The form then loads the new
  values, keeps yours and asks you to check before saving again.
- Photos are saved at once, apart from the form.

## How orders and history work

- "All orders" is for admins: every order, newest first, by status and by customer. The filter is in the address. The
  server compares the whole username, so a part of it finds nothing.
- The list and an open order follow the live connection, like the queue. That includes new orders and orders that were
  not paid in time.
- The history of an order and of a product names who changed what, when, and the value before. "Automatic" is the
  server itself, for example when an order was not paid in time.
- The history of a product is behind the "History" button on its page. A customer who reserves or buys units is in it
  too.

- An open order also lists its payments: what was paid, declined and refunded, with Paymob's transaction numbers.
  Refunds are automatic. One in red did not work for a day, and has to be made in Paymob's dashboard. The page does not
  hear about refunds, so reload it to see the latest.

## Build for a real server

```sh
API_URL=https://api.example.com/api npm run build:release
```

In PowerShell, run `$env:API_URL = "https://api.example.com/api"` first. The files are in
`dist/inventory-staff-dashboard/browser`. The address is part of them, so build again for another server.

- The web server must answer every address that is not a file with `index.html`, because the pages have their own
  addresses.
- Serve the app over https.
- Start the backend with the address of the app in `cors.allowed-origins`, which also covers the WebSocket.

## How the login works

- The access token stays in memory. The refresh token is in `localStorage`, so a reload does not log anyone out.
- A refresh token works once. Tabs take turns with a browser lock, so they cannot log each other out.
- Because scripts could read `localStorage`, the Content Security Policy in `src/index.html` allows only scripts of
  the app itself.
- `GET /auth/me` decides the menu and the pages. The server checks every request again.

For development, the address of the backend is in `angular.json` (`define`) and, for requests, photos and the WebSocket,
in the Content Security Policy. `scripts/release.mjs` replaces both.
