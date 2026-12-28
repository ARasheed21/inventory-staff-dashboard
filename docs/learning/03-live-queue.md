# Phase 3: what the live queue teaches about Angular

Each part names the idea, the closest thing in the Flutter app, and the code to read.

## Observables (Stream)

An RxJS `Observable` is a Dart `Stream`: values that arrive over time. A signal always has a value now, an observable
tells you when something happens. "An order changed" is an event, so it is an observable. "Live" or "offline" is a
state, so it is a signal. [`live-orders.ts`](../../src/app/core/live/live-orders.ts) offers one of each.

- An observable does nothing until somebody calls `subscribe`. Here, that opens the connection.
- `share()` gives all listeners the same connection, and closes it when the last one leaves. A broadcast
  `StreamController` with `onListen` and `onCancel` does the same.

## Operators (Stream methods)

`pipe(…)` puts steps between the source and the listener.

| Operator               | What it does here                                                       |
| ---------------------- | ----------------------------------------------------------------------- |
| `map`, `filter`        | As in Dart: take the id out of a message, skip other orders             |
| `merge`                | Joins the messages and the "load anyway" hints                          |
| `switchMap`            | Starts a new inner stream and drops the last one: poll, or stop polling |
| `distinctUntilChanged` | Skips repeats, so a failed attempt does not start the 30 seconds anew   |
| `auditTime(300)`       | Waits 300 ms and passes on the newest, so ten messages make one request |

## Between observables and signals

- `toObservable(signal)` in [`live-orders.ts`](../../src/app/core/live/live-orders.ts) watches who is logged in. With
  `switchMap`, a logout ends the connection and the next user gets their own.
- The other way, [`queue-page.ts`](../../src/app/features/fulfillment/queue-page.ts) subscribes and changes a signal.
  The `resource` reads that signal and loads again. `toSignal` is the short form when you only want the last value.
- `takeUntilDestroyed()` ends the subscription with the page, like `cancel()` in `dispose()`. Without it, the page would
  keep the connection open after it is gone.

## A hint, not data

The message says `PAID`, but the page never uses that. It asks the server again, so a message that is late, lost or
repeated cannot show something wrong. That is also why the same code works for polling.

## Time in tests

[`live-orders.spec.ts`](../../src/app/core/live/live-orders.spec.ts) uses `vi.useFakeTimers()`, as `fakeAsync` does in
`flutter_test`, so 95 seconds pass at once. The real STOMP library runs against a fake socket in which the test plays
the server.

## Try it

1. Open the queue in two windows and ship an order in one. Watch the network tab of the other.
2. Stop the backend, wait for "No live connection", and start it again. Since its data is in memory, log in again.
3. Remove `distinctUntilChanged()` in [`live-orders.ts`](../../src/app/core/live/live-orders.ts). Which test fails, and
   why?
