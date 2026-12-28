import { Component, computed, input } from '@angular/core';

const LABELS: Partial<Record<string, string>> = {
  PENDING: 'Waiting for payment',
  PAID: 'Paid',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export const ORDER_STATUSES = Object.keys(LABELS);

/** The status of an order in words. */
export function statusName(status: string): string {
  return LABELS[status] ?? status;
}

@Component({
  selector: 'app-status-label',
  template: `{{ label() }}`,
  styles: `
    :host {
      padding: var(--spacing-xs) var(--spacing-md);
      border-radius: var(--radius-lg);
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
      font: var(--mat-sys-label-large);
      white-space: nowrap;
    }
  `,
})
export class StatusLabel {
  readonly status = input.required<string>();
  protected readonly label = computed(() => statusName(this.status()));
}
