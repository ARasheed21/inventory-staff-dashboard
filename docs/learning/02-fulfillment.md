# Phase 2: what packing and shipping teach about Angular

Each part names the idea, the closest thing in the Flutter app, and the code to read.

## `resource` (AsyncState)

A `resource` loads data and gives you signals for it: `value()`, `isLoading()` and `error()`.

- `params` says what to load. It reads signals, so the resource loads again whenever one of them changes. In
  [`order-page.ts`](../../src/app/features/fulfillment/order-page.ts) that is the id in the address.
- `loader` does the request and answers with a promise. If the params change first, the old answer is ignored, so a slow
  answer can never replace a newer one.
- `reload()` asks again with the same params. `set()` puts in a value that you already have: the order that the server
  sent back after "Mark as shipped".
- It is only for reading. Shipping an order is a normal method, because a resource may drop a request that is no longer
  needed.

`value()` throws when the last load failed. Ask `hasValue()` first.

## `linkedSignal`

A `computed` that you may also change. It starts again when its source changes.

- `packed` in [`order-page.ts`](../../src/app/features/fulfillment/order-page.ts) holds the ticks. They change with every
  click, and start empty when another order is loaded.
- [`last-value.ts`](../../src/app/core/last-value.ts) uses the previous value too. The list stays on the screen while it
  loads again, but never under the name of another list.

## Child routes (ShellRoute)

In [`fulfillment.routes.ts`](../../src/app/features/fulfillment/fulfillment.routes.ts), the order page is a child of the
queue page. The queue has its own `<router-outlet>`, and stays as it is while the order next to it changes.

- With `withComponentInputBinding()`, the `:orderId` of the path and the `?list=` and `?page=` after it all arrive in
  inputs with those names.
- What the user looks at is in the address, not in a service. Reload, back and a copied link then work without any code.
- Opening another order keeps the same `OrderPage` object and changes its `orderId`. So after every `await`, check that
  the order is still the same one, as `markAs` does.
- `providers` on a route makes a service that only this part of the app can use.

## Material: tabs, list, dialog, snack bar

- [`queue-page.html`](../../src/app/features/fulfillment/queue-page.html): the tabs and the list items are links, so
  they have an address and open in a new tab.
- [`confirm-dialog.ts`](../../src/app/shared/confirm-dialog.ts): `MatDialog.open(…)` is `showDialog`, and
  `afterClosed()` is the answer that `Navigator.pop` gives back. `firstValueFrom` makes a promise of it.
- `MatSnackBar` is `ScaffoldMessenger`. It stays when the page changes, so the result is told even after the worker has
  opened the next order.

## Try it

1. Add the total number of orders to the heading of the queue. Which signal has it?
2. Replace `lastValue(this.queue, …)` with `this.queue.value` in
   [`queue-page.ts`](../../src/app/features/fulfillment/queue-page.ts). Which tests fail, and why?
3. Open an order, delete a letter of its id in the address, and follow how the page finds its message.
