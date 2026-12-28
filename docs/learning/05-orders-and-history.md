# Phase 5: what orders and history teach about Angular

Each part names the idea, the closest thing in the Flutter app, and the code to read.

## Filters in the address (go_router query parameters)

In [`orders-page.ts`](../../src/app/features/orders/orders-page.ts), the filter is not a field of the page. It is the
address, `/orders?status=paid&customer=mona`. Reloading, the back button and sending somebody the link then work without
extra code.

- `withComponentInputBinding()` in [`app.config.ts`](../../src/app/app.config.ts) puts query parameters into `input()`s
  of the same name.
- The way is a circle: a choice changes the address, the address changes the inputs, the inputs are the `params` of the
  `resource`, and the resource loads.
- An address can hold anything, so `currentStatus` accepts only a status that exists.
- `queryParamsHandling: 'preserve'` takes the filter along to the order, so "Back to all orders" finds it again. The
  history of a product has its own `historyPage`, because `page` belongs to the product list.

## Content inside a component (child)

[`live-heading.ts`](../../src/app/shared/live-heading.ts) has `<ng-content />`: whatever a page writes between its tags
appears there, like the `child` of a widget. The queue, the list and the order share it and keep their own `<h1>`.

## Data that describes how to show data (a list of builders)

[`history.ts`](../../src/app/shared/history.ts) knows nothing about orders or products. It gets `fields`, each with a
label and a function that turns a snapshot into text. If the text before and after is the same, nothing is shown. The
order page has one field and the product page six.

## Your own RxJS operator (extension on Stream)

[`collect-changes.ts`](../../src/app/core/live/collect-changes.ts) joins `filter` and `auditTime` with `pipe`. Two
features used the same pair, and now they share its name too.

## A production build (`--dart-define`)

- `npm run build` removes unused code, shortens names and puts a hash into each file name. A browser may keep such a
  file forever, because a new version has another name.
- `define` in [`angular.json`](../../angular.json) replaces `API_URL` in the code while building, like `--dart-define`.
- The Content Security Policy is in `index.html`, which `define` does not reach.
  [`release.mjs`](../../scripts/release.mjs) writes it after the build, and refuses an address without https.

## Try it

1. Add "placed after" as a filter. What has to change in the backend first?
2. Change `replaceUrl` to `false` in `filter` of [`orders-page.ts`](../../src/app/features/orders/orders-page.ts). What
   does the back button do now?
3. Build a release, change one page, and build again. Which files got another name, and why more than one?
