import { Routes } from '@angular/router';

import { MessagePage } from '../../shared/message-page';

export default [
  {
    path: '',
    title: 'Order queue',
    component: MessagePage,
    data: {
      heading: 'Order queue',
      text: 'Paid orders that wait to be packed will be listed here. This page comes in phase 2.',
    },
  },
] satisfies Routes;
