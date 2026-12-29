import { inject, Injectable } from '@angular/core';

import { Api } from '../../api/api';
import { orderHistory } from '../../api/fn/audit/order-history';
import { getOrder } from '../../api/fn/orders/get-order';
import { listOrders, ListOrders$Params } from '../../api/fn/orders/list-orders';
import { orderPayments } from '../../api/fn/payments/order-payments';
import { AuditEntryResponse } from '../../api/models/audit-entry-response';
import { OrderListResponse } from '../../api/models/order-list-response';
import { OrderPaymentResponse } from '../../api/models/order-payment-response';
import { OrderResponse } from '../../api/models/order-response';

export const PAGE_SIZE = 20;

/** The orders of all customers, as admins see them. */
@Injectable()
export class Orders {
  readonly #api = inject(Api);

  /** One page of the matching orders, newest first. The first page is 0. */
  list(filter: Omit<ListOrders$Params, 'size'>): Promise<OrderListResponse> {
    return this.#api.invoke(listOrders, { ...filter, size: PAGE_SIZE });
  }

  get(id: string): Promise<OrderResponse> {
    return this.#api.invoke(getOrder, { id });
  }

  /** Every change of the order, oldest first. */
  history(id: string): Promise<AuditEntryResponse[]> {
    return this.#api.invoke(orderHistory, { id });
  }

  /** Every time that the customer started to pay, oldest first. */
  payments(id: string): Promise<OrderPaymentResponse[]> {
    return this.#api.invoke(orderPayments, { id });
  }
}
