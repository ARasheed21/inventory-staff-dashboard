import { Component, computed, inject, input, resource, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';

import { describeError, hasStatus } from '../../core/errors/describe-error';
import { ErrorMessage } from '../../shared/error-message';
import { ProductForm } from './product-form';
import { ProductPhotos } from './product-photos';
import { Products } from './products';

/** Adds a product, or changes the one in the address. */
@Component({
  selector: 'app-product-page',
  imports: [
    ErrorMessage,
    MatButtonModule,
    MatProgressBarModule,
    ProductForm,
    ProductPhotos,
    RouterLink,
  ],
  templateUrl: './product-page.html',
  styleUrl: './product-page.scss',
})
export class ProductPage {
  readonly #products = inject(Products);

  /** From the address. Missing for a new product. */
  readonly productId = input<string>();

  protected readonly product = resource({
    params: () => this.productId(),
    loader: ({ params: id }) => this.#products.get(id),
  });
  protected readonly notFound = computed(() => hasStatus(this.product.error(), 404));
  protected readonly errorText = computed(() => describeError(this.product.error()));

  protected readonly form = viewChild(ProductForm);

  /** For the router: asks first when something would be lost. */
  canLeave(): boolean | Promise<boolean> {
    return this.form()?.canLeave() ?? true;
  }
}
