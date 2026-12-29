# Payments: what one more section teaches about Angular

Each part names the idea, the closest thing in the Flutter app, and the code to read.

## Three requests, one page (several FutureBuilders)

[`order-details-page.ts`](../../src/app/features/orders/order-details-page.ts) has a `resource` each for the order, its
history and its payments. All three use the same `params`, so "Try again" and a live message load them together. Each has
its own error, so the order stays visible when only the payments fail. The progress bar needs one answer for all of
them, which is a `computed`.

## A component that only shows (StatelessWidget)

[`order-payments.ts`](../../src/app/features/orders/order-payments.ts) loads nothing and changes nothing. It turns the
payments into lines with `computed`, and the template only prints lines. That keeps every `if` out of the template.

## A record that must be complete (switch over an enum)

`PAID` is a `Record` with the refund states of the contract as its keys. When the backend adds a state, the generated
type grows and the build fails until the new state has a text, like an exhaustive `switch` in Dart.

## Try it

1. Delete the line `STUCK` in `PAID` and run `npm run build`. What does the compiler say?
2. The page hears nothing about refunds. Which message would the backend have to send, and what would change here?
