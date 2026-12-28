import { Routes } from '@angular/router';

import { MessagePage } from '../../shared/message-page';

export default [
  {
    path: '',
    title: 'Products',
    component: MessagePage,
    data: {
      heading: 'Products',
      text: 'Products can be added and edited here. This page comes in phase 4.',
    },
  },
] satisfies Routes;
