import { DOCUMENT, inject, Injectable, signal } from '@angular/core';

export type StockLevel = 'out' | 'low' | 'enough';

const KEY = 'inventory-staff.low-stock-limit';
const FIRST_LIMIT = 10;

/** Knows from how many free units on a product is running low. Everybody chooses that in their own browser. */
@Injectable({ providedIn: 'root' })
export class LowStock {
  readonly #storage = inject(DOCUMENT).defaultView!.localStorage;
  readonly #limit = signal(toLimit(this.#storage.getItem(KEY)) ?? FIRST_LIMIT);

  readonly limit = this.#limit.asReadonly();

  /** False when the text is not a whole number. The limit then stays as it is. */
  change(text: string): boolean {
    const limit = toLimit(text);
    if (limit === null) {
      return false;
    }
    this.#limit.set(limit);
    this.#storage.setItem(KEY, String(limit));
    return true;
  }

  levelOf(free: number): StockLevel {
    return free <= 0 ? 'out' : free <= this.#limit() ? 'low' : 'enough';
  }
}

function toLimit(text: string | null): number | null {
  return text !== null && /^\d{1,9}$/.test(text.trim()) ? Number(text) : null;
}
