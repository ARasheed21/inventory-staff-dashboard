import { Component, computed, inject, input } from '@angular/core';

import { LowStock } from '../core/stock/low-stock';

/** Warns about a product that is running low. It shows nothing when there is enough. */
@Component({
  selector: 'app-stock-label',
  template: `
    @switch (level()) {
      @case ('out') {
        <span class="out">Out of stock</span>
      }
      @case ('low') {
        <span class="low">Low stock</span>
      }
    }
  `,
  styles: `
    span {
      padding: var(--spacing-xs) var(--spacing-sm);
      border-radius: var(--radius-lg);
      font: var(--mat-sys-label-medium);
      white-space: nowrap;
    }
    .out {
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }
    .low {
      background: var(--mat-sys-tertiary-container);
      color: var(--mat-sys-on-tertiary-container);
    }
  `,
})
export class StockLabel {
  readonly #lowStock = inject(LowStock);

  /** The units that a customer can still order. */
  readonly free = input.required<number>();
  protected readonly level = computed(() => this.#lowStock.levelOf(this.free()));
}
