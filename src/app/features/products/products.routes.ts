import { Routes } from '@angular/router';

import { unsavedChangesGuard } from '../../core/unsaved-changes';
import { ProductHistoryPage } from './product-history-page';
import { ProductPage } from './product-page';
import { Products } from './products';
import { ProductsPage } from './products-page';

const canDeactivate = [unsavedChangesGuard];

export default [
  {
    path: '',
    providers: [Products],
    children: [
      { path: '', title: 'Products', component: ProductsPage },
      { path: 'new', title: 'Add a product', component: ProductPage, canDeactivate },
      { path: ':productId', title: 'Edit a product', component: ProductPage, canDeactivate },
      { path: ':productId/history', title: 'Product history', component: ProductHistoryPage },
    ],
  },
] satisfies Routes;
