import { inject, Injectable, signal } from '@angular/core';

import { Api } from '../../api/api';
import { deliverOrder } from '../../api/fn/orders/deliver-order';
import { fulfillmentOrder } from '../../api/fn/orders/fulfillment-order';
import { fulfillmentQueue } from '../../api/fn/orders/fulfillment-queue';
import { shipOrder } from '../../api/fn/orders/ship-order';
import { OrderListResponse } from '../../api/models/order-list-response';
import { OrderResponse } from '../../api/models/order-response';

export const PAGE_SIZE = 20;

/** The orders that the warehouse works on. */
@Injectable()
export class FulfillmentOrders {
  readonly #api = inject(Api);
  readonly #revision = signal(0);

  /** Changes when the queue may be out of date. */
  readonly revision = this.#revision.asReadonly();

  queueChanged(): void {
    this.#revision.update((revision) => revision + 1);
  }

  /** One page of the orders with this status, oldest first. The first page is 0. */
  list(status: string, page: number): Promise<OrderListResponse> {
    return this.#api.invoke(fulfillmentQueue, { status, page, size: PAGE_SIZE });
  }

  get(id: string): Promise<OrderResponse> {
    return this.#api.invoke(fulfillmentOrder, { id });
  }

  ship(id: string): Promise<OrderResponse> {
    return this.#api.invoke(shipOrder, { id });
  }

  deliver(id: string): Promise<OrderResponse> {
    return this.#api.invoke(deliverOrder, { id });
  }
}
