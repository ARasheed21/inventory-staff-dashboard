import { ActivatedRouteSnapshot, Routes } from '@angular/router';

import { FulfillmentOrders } from './fulfillment-orders';
import { orderName } from './order-name';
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
