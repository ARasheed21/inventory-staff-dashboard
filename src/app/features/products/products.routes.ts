import { Routes } from '@angular/router';

import { ProductPage } from './product-page';
import { Products } from './products';
import { ProductsPage } from './products-page';

const canDeactivate = [(page: ProductPage) => page.canLeave()];

export default [
  {
    path: '',
    providers: [Products],
    children: [
      { path: '', title: 'Products', component: ProductsPage },
      { path: 'new', title: 'Add a product', component: ProductPage, canDeactivate },
      { path: ':productId', title: 'Edit a product', component: ProductPage, canDeactivate },
    ],
  },
] satisfies Routes;
