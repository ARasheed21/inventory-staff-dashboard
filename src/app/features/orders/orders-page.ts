import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { Params, Router, RouterLink } from '@angular/router';

import { OrderResponse } from '../../api/models/order-response';
import { describeError } from '../../core/errors/describe-error';
import { lastValue } from '../../core/last-value';
import { collectChanges } from '../../core/live/collect-changes';
import { LiveOrders } from '../../core/live/live-orders';
import { toPageNumber } from '../../core/page-number';
import { ErrorMessage } from '../../shared/error-message';
import { LiveHeading } from '../../shared/live-heading';
import { orderName } from '../../shared/order-name';
import { Pages } from '../../shared/pages';
import { SearchField } from '../../shared/search-field';
import { ORDER_STATUSES, StatusLabel, statusName } from '../../shared/status-label';
import { Orders, PAGE_SIZE } from './orders';

/** In the address, a status is in small letters. */
const STATUSES = ORDER_STATUSES.map((status) => ({
  name: status.toLowerCase(),
  label: statusName(status),
  status,
}));

/** Every order of every customer, newest first. The server filters and makes the pages. */
@Component({
  selector: 'app-orders-page',
  imports: [
    CurrencyPipe,
    DatePipe,
    ErrorMessage,
    LiveHeading,
    MatButtonModule,
    MatFormFieldModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    Pages,
    RouterLink,
    SearchField,
    StatusLabel,
  ],
  templateUrl: './orders-page.html',
  styleUrl: './orders-page.scss',
})
export class OrdersPage {
  readonly #orders = inject(Orders);
  readonly #router = inject(Router);

  /** All from the address, so they can be anything. */
  readonly status = input<string>();
  readonly customer = input<string>();
  readonly page = input<string>();

  protected readonly statuses = STATUSES;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly columns = ['order', 'customer', 'placed', 'units', 'total', 'status'];
  protected readonly currentStatus = computed(() =>
    STATUSES.find(({ name }) => name === this.status()),
  );
  protected readonly pageNumber = computed(() => toPageNumber(this.page()));

  readonly #revision = signal(0);
  protected readonly orders = resource({
    params: () => ({
      status: this.currentStatus()?.status,
      customerId: this.customer() || undefined,
      page: this.pageNumber() - 1,
      revision: this.#revision(),
    }),
    loader: ({ params: { status, customerId, page } }) =>
      this.#orders.list({ status, customerId, page }),
  });
  protected readonly shown = lastValue(this.orders, () =>
    JSON.stringify([this.currentStatus()?.name, this.customer(), this.pageNumber()]),
  );
  protected readonly error = computed(() => {
    const error = this.orders.error();
    return error && describeError(error);
  });

  protected readonly orderName = orderName;

  constructor() {
    inject(LiveOrders)
      .changes.pipe(collectChanges(), takeUntilDestroyed())
      .subscribe(() => this.refresh());
  }

  protected refresh(): void {
    this.#revision.update((revision) => revision + 1);
  }

  protected unitsOf(order: OrderResponse): number {
    return order.items.reduce((sum, item) => sum + item.quantity, 0);
  }

  protected filter(queryParams: Params): void {
    void this.#router.navigate([], {
      queryParams: { ...queryParams, page: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
