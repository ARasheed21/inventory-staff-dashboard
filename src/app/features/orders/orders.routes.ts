import { Routes } from '@angular/router';

import { MessagePage } from '../../shared/message-page';

export default [
  {
    path: '',
    title: 'All orders',
    component: MessagePage,
    data: {
      heading: 'All orders',
      text: 'All orders and their history will be listed here. This page comes in phase 5.',
    },
  },
] satisfies Routes;
