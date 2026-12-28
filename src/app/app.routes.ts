import { Routes } from '@angular/router';

import { guestGuard, roleGuard, staffGuard } from './core/auth/guards';
import { MENU } from './core/layout/navigation';
import { Shell } from './core/layout/shell';
import { MessagePage } from './shared/message-page';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadChildren: () => import('./features/auth/auth.routes'),
  },
  {
    path: '',
    component: Shell,
    canActivate: [staffGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: MENU.fulfillment.path },
      {
        path: MENU.fulfillment.path,
        canActivate: [roleGuard(...MENU.fulfillment.roles)],
        loadChildren: () => import('./features/fulfillment/fulfillment.routes'),
      },
      {
        path: MENU.stock.path,
        canActivate: [roleGuard(...MENU.stock.roles)],
        loadChildren: () => import('./features/stock/stock.routes'),
      },
      {
        path: MENU.products.path,
        canActivate: [roleGuard(...MENU.products.roles)],
        loadChildren: () => import('./features/products/products.routes'),
      },
      {
        path: MENU.orders.path,
        canActivate: [roleGuard(...MENU.orders.roles)],
        loadChildren: () => import('./features/orders/orders.routes'),
      },
      {
        path: 'no-access',
        title: 'No access',
        component: MessagePage,
        data: {
          heading: 'No access',
          text: 'Your account cannot open this page. Ask an admin if you need it.',
          homeLink: true,
        },
      },
      {
        path: '**',
        title: 'Page not found',
        component: MessagePage,
        data: {
          heading: 'Page not found',
          text: 'There is no page at this address.',
          homeLink: true,
        },
      },
    ],
  },
];
