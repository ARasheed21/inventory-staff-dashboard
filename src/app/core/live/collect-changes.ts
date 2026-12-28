import { auditTime, filter, OperatorFunction, pipe } from 'rxjs';

/** Messages often come together, for example after a reconnect. They make one request. */
const COLLECT_MS = 300;

/** For the `changes` of `LiveOrders`: emits when this order, or without an id any order, may have changed. */
export function collectChanges(orderId?: () => string): OperatorFunction<string | null, unknown> {
  return pipe(
    filter((changed) => !orderId || !changed || changed === orderId()),
    auditTime(COLLECT_MS),
  );
}
