import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';

import { describeError, hasStatus } from '../../core/errors/describe-error';
import { lastValue } from '../../core/last-value';
import { collectChanges } from '../../core/live/collect-changes';
import { LiveOrders } from '../../core/live/live-orders';
import { DeliveryAddress } from '../../shared/delivery-address';
import { ErrorMessage } from '../../shared/error-message';
import { History, HistoryField } from '../../shared/history';
import { LiveHeading } from '../../shared/live-heading';
import { orderName } from '../../shared/order-name';
import { StatusLabel, statusName } from '../../shared/status-label';
import { Orders } from './orders';

/** Nothing else about an order changes after it was placed. */
const FIELDS: readonly HistoryField[] = [
  { label: 'Status', text: ({ status }) => statusName(status) },
];

/** The list of the order queue that has the orders with this status. */
const QUEUES: Partial<Record<string, Record<string, string>>> = {
  PAID: {},
  SHIPPED: { list: 'shipped' },
};

/** Everything about one order, and who changed it. */
@Component({
  selector: 'app-order-details-page',
  imports: [
    CurrencyPipe,
    DatePipe,
    DeliveryAddress,
    ErrorMessage,
    History,
    LiveHeading,
    MatButtonModule,
    MatProgressBarModule,
    RouterLink,
    StatusLabel,
  ],
  templateUrl: './order-details-page.html',
  styleUrl: './order-details-page.scss',
})
export class OrderDetailsPage {
  readonly #orders = inject(Orders);

  /** From the address. */
  readonly orderId = input.required<string>();

  readonly #revision = signal(0);
  readonly #params = () => ({ id: this.orderId(), revision: this.#revision() });

  protected readonly loadedOrder = resource({
    params: this.#params,
    loader: ({ params }) => this.#orders.get(params.id),
  });
  protected readonly order = lastValue(this.loadedOrder, this.orderId);
  protected readonly orderError = computed(() => this.loadedOrder.error());
  protected readonly notFound = computed(() => hasStatus(this.orderError(), 404));

  protected readonly loadedHistory = resource({
    params: this.#params,
    loader: ({ params }) => this.#orders.history(params.id),
  });
  protected readonly history = lastValue(this.loadedHistory, this.orderId);
  protected readonly historyError = computed(() => this.loadedHistory.error());

  protected readonly queue = computed(() => QUEUES[this.order()?.status ?? '']);
  protected readonly fields = FIELDS;
  protected readonly orderName = orderName;
  protected readonly describeError = describeError;

  constructor() {
    inject(LiveOrders)
      .changes.pipe(collectChanges(this.orderId), takeUntilDestroyed())
      .subscribe(() => this.refresh());
  }

  protected refresh(): void {
    this.#revision.update((revision) => revision + 1);
  }
}
