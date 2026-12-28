import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, input, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { Params, Router, RouterLink } from '@angular/router';

import { describeError } from '../../core/errors/describe-error';
import { lastValue } from '../../core/last-value';
import { toPageNumber } from '../../core/page-number';
import { ErrorMessage } from '../../shared/error-message';
import { Pages } from '../../shared/pages';
import { SearchField } from '../../shared/search-field';
import { StockLabel } from '../../shared/stock-label';
import { PAGE_SIZE, Products } from './products';

/** The catalog, to find the product to change. The server searches and makes the pages. */
@Component({
  selector: 'app-products-page',
  imports: [
    CurrencyPipe,
    ErrorMessage,
    MatButtonModule,
    MatFormFieldModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    Pages,
    RouterLink,
    SearchField,
    StockLabel,
  ],
  templateUrl: './products-page.html',
  styleUrl: './products-page.scss',
})
export class ProductsPage {
  readonly #products = inject(Products);
  readonly #router = inject(Router);

  /** All from the address, so they can be anything. */
  readonly search = input<string>();
  readonly category = input<string>();
  readonly page = input<string>();

  protected readonly pageSize = PAGE_SIZE;
  protected readonly columns = ['photo', 'name', 'category', 'price', 'free', 'level'];
  protected readonly pageNumber = computed(() => toPageNumber(this.page()));

  protected readonly products = resource({
    params: () => ({
      search: this.search() || undefined,
      category: this.category() || undefined,
      page: this.pageNumber() - 1,
    }),
    loader: ({ params }) => this.#products.list(params),
  });
  protected readonly shown = lastValue(this.products, () =>
    JSON.stringify([this.search(), this.category(), this.pageNumber()]),
  );
  protected readonly error = computed(() => {
    const error = this.products.error();
    return error && describeError(error);
  });

  readonly #loadedCategories = resource({ loader: () => this.#products.categories() });
  /** Without an answer, the list only has the category from the address. */
  protected readonly categories = computed(() => {
    const loaded = this.#loadedCategories.hasValue() ? this.#loadedCategories.value() : [];
    const current = this.category();
    return current && !loaded.includes(current) ? [current, ...loaded] : loaded;
  });

  protected photo(url: string): string {
    return this.#products.photoAddress(url);
  }

  protected filter(queryParams: Params): void {
    void this.#router.navigate([], {
      queryParams: { ...queryParams, page: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
