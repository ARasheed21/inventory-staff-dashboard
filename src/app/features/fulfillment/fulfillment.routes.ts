import { ActivatedRouteSnapshot, Routes } from '@angular/router';

import { orderName } from '../../shared/order-name';
import { FulfillmentOrders } from './fulfillment-orders';
import { OrderPage } from './order-page';
import { QueuePage } from './queue-page';

export default [
  {
    path: '',
    title: 'Order queue',
    component: QueuePage,
    providers: [FulfillmentOrders],
    children: [
      {
        path: ':orderId',
        title: (route: ActivatedRouteSnapshot) => orderName(route.params['orderId']),
        component: OrderPage,
      },
    ],
  },
] satisfies Routes;
