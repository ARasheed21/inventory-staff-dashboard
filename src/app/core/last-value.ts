import { linkedSignal, Resource, Signal } from '@angular/core';

/**
 * The value of a resource, which stays while the resource loads again or fails. It is forgotten as soon as `key`
 * changes, so that nothing is shown under the name of something else.
 */
export function lastValue<T>(
  resource: Resource<T | undefined>,
  key: () => unknown,
): Signal<T | undefined> {
  return linkedSignal<{ key: unknown; value: T | undefined }, T | undefined>({
    source: () => ({ key: key(), value: resource.hasValue() ? resource.value() : undefined }),
    computation: ({ key, value }, previous) =>
      value ?? (previous?.source.key === key ? previous?.value : undefined),
  });
}
