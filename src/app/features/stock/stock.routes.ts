import { Routes } from '@angular/router';

import { MessagePage } from '../../shared/message-page';

export default [
  {
    path: '',
    title: 'Stock',
    component: MessagePage,
    data: {
      heading: 'Stock',
      text: 'Free, reserved and low stock will be listed here. This page comes in phase 4.',
    },
  },
] satisfies Routes;
