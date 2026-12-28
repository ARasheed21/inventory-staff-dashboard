import { formatCurrency, getCurrencySymbol } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';

import { describeError, hasStatus } from '../../core/errors/describe-error';
import { lastValue } from '../../core/last-value';
import { toPageNumber } from '../../core/page-number';
import { ErrorMessage } from '../../shared/error-message';
import { History, HistoryField } from '../../shared/history';
import { Pages } from '../../shared/pages';
import { PAGE_SIZE, Products } from './products';
import { LABELS } from './product-values';

/** Who changed a product and its stock. Orders change it too, so there can be many pages. */
@Component({
  selector: 'app-product-history-page',
  imports: [ErrorMessage, History, MatButtonModule, MatProgressBarModule, Pages, RouterLink],
  templateUrl: './product-history-page.html',
  styleUrl: './product-history-page.scss',
})
export class ProductHistoryPage {
  readonly #products = inject(Products);
  readonly #locale = inject(LOCALE_ID);

  /** All from the address. `page` is the page of the product list, to which the admin goes back. */
  readonly productId = input.required<string>();
  readonly historyPage = input<string>();

  protected readonly pageSize = PAGE_SIZE;
  protected readonly pageNumber = computed(() => toPageNumber(this.historyPage()));

  protected readonly history = resource({
    params: () => ({ id: this.productId(), page: this.pageNumber() - 1 }),
    loader: ({ params }) => this.#products.history(params.id, params.page),
  });
  protected readonly shown = lastValue(
    this.history,
    () => `${this.productId()} ${this.pageNumber()}`,
  );
  protected readonly notFound = computed(() => hasStatus(this.history.error(), 404));
  protected readonly error = computed(() => {
    const error = this.history.error();
    return error && describeError(error);
  });

  /** Only for the heading, so the page also works without it. */
  readonly #product = resource({
    params: () => this.productId(),
    loader: ({ params: id }) => this.#products.get(id),
  });
  protected readonly name = computed(() =>
    this.#product.hasValue() ? this.#product.value().name : null,
  );

  protected readonly fields: readonly HistoryField[] = [
    { label: LABELS.quantityInStock, text: ({ quantityInStock }) => `${quantityInStock ?? ''}` },
    { label: 'Reserved', text: ({ quantityReserved }) => `${quantityReserved ?? ''}` },
    { label: LABELS.name, text: ({ name }) => name },
    { label: LABELS.price, text: ({ price, currency }) => this.#money(Number(price), currency) },
    { label: LABELS.category, text: ({ category }) => category ?? '' },
    { label: LABELS.description, text: ({ description }) => description ?? '' },
  ];

  #money(price: number, currency: string): string {
    return formatCurrency(
      price,
      this.#locale,
      getCurrencySymbol(currency, 'wide', this.#locale),
      currency,
    );
  }
}
