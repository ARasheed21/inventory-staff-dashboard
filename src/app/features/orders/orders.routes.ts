import { ActivatedRouteSnapshot, Routes } from '@angular/router';

import { orderName } from '../../shared/order-name';
import { OrderDetailsPage } from './order-details-page';
import { Orders } from './orders';
import { OrdersPage } from './orders-page';

export default [
  {
    path: '',
    providers: [Orders],
    children: [
      { path: '', title: 'All orders', component: OrdersPage },
      {
        path: ':orderId',
        title: (route: ActivatedRouteSnapshot) => orderName(route.params['orderId']),
        component: OrderDetailsPage,
      },
    ],
  },
] satisfies Routes;
