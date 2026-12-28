import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatListModule } from '@angular/material/list';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { OrderResponse } from '../../api/models/order-response';
import { describeError } from '../../core/errors/describe-error';
import { lastValue } from '../../core/last-value';
import { ErrorMessage } from '../../shared/error-message';
import { FulfillmentOrders, PAGE_SIZE } from './fulfillment-orders';
import { orderName } from './order-name';
import { units } from './units';

const LISTS = [
  { name: 'to-ship', label: 'To ship', status: 'PAID', empty: 'No orders to ship.' },
  { name: 'shipped', label: 'Shipped', status: 'SHIPPED', empty: 'No orders on their way.' },
  { name: 'delivered', label: 'Delivered', status: 'DELIVERED', empty: 'No delivered orders.' },
] as const;

/** The queue stays on the left while an order, its child route, is open on the right. */
@Component({
  selector: 'app-queue-page',
  imports: [
    DatePipe,
    ErrorMessage,
    MatButtonModule,
    MatListModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatTabsModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
  ],
  templateUrl: './queue-page.html',
  styleUrl: './queue-page.scss',
})
export class QueuePage {
  readonly #orders = inject(FulfillmentOrders);
  readonly #router = inject(Router);

  /** Both from the address, so they can be anything. */
  readonly list = input<string>();
  readonly page = input<string>();

  protected readonly lists = LISTS;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly current = computed(
    () => LISTS.find((list) => list.name === this.list()) ?? LISTS[0],
  );
  protected readonly pageNumber = computed(() => {
    const number = Number(this.page());
    return Number.isInteger(number) && number > 0 ? number : 1;
  });
  protected readonly orderIsOpen = signal(false);
  protected readonly liveState = this.#orders.liveState;

  protected readonly queue = resource({
    params: () => ({
      status: this.current().status,
      page: this.pageNumber() - 1,
      revision: this.#orders.revision(),
    }),
    loader: ({ params }) => this.#orders.list(params.status, params.page),
  });
  protected readonly shown = lastValue(
    this.queue,
    () => `${this.current().name} ${this.pageNumber()}`,
  );
  protected readonly error = computed(() => {
    const error = this.queue.error();
    return error && describeError(error);
  });

  protected readonly orderName = orderName;

  constructor() {
    this.#orders
      .changes()
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.#orders.queueChanged());
  }

  protected unitsOf(order: OrderResponse): string {
    return units(order.items.reduce((sum, item) => sum + item.quantity, 0));
  }

  protected refresh(): void {
    this.#orders.queueChanged();
  }

  protected turnTo({ pageIndex }: PageEvent): void {
    void this.#router.navigate([], {
      queryParams: { page: pageIndex > 0 ? pageIndex + 1 : null },
      queryParamsHandling: 'merge',
    });
  }
}
