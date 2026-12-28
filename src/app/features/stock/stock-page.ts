import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { Params, Router, RouterLink } from '@angular/router';

import { Api } from '../../api/api';
import { getReservedInventory } from '../../api/fn/inventory/get-reserved-inventory';
import { ReservedInventoryItem } from '../../api/models/reserved-inventory-item';
import { Session } from '../../core/auth/session';
import { describeError } from '../../core/errors/describe-error';
import { lastValue } from '../../core/last-value';
import { toPageNumber } from '../../core/page-number';
import { LowStock } from '../../core/stock/low-stock';
import { ErrorMessage } from '../../shared/error-message';
import { Pages } from '../../shared/pages';
import { SearchField } from '../../shared/search-field';
import { StockLabel } from '../../shared/stock-label';

const PAGE_SIZE = 20;

const NAMES = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

type Compare = (a: ReservedInventoryItem, b: ReservedInventoryItem) => number;
const byName: Compare = (a, b) => NAMES.compare(a.name, b.name);
const COMPARE: Partial<Record<string, Compare>> = {
  shelf: (a, b) => a.quantityInStock - b.quantityInStock,
  reserved: (a, b) => a.quantityReserved - b.quantityReserved,
  free: (a, b) => a.quantityAvailable - b.quantityAvailable,
};

/** What is on the shelf, reserved and free. The server sends all products at once, so the rest happens here. */
@Component({
  selector: 'app-stock-page',
  imports: [
    ErrorMessage,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatSortModule,
    MatTableModule,
    Pages,
    RouterLink,
    SearchField,
    StockLabel,
  ],
  templateUrl: './stock-page.html',
  styleUrl: './stock-page.scss',
})
export class StockPage {
  readonly #api = inject(Api);
  readonly #router = inject(Router);
  readonly #session = inject(Session);
  readonly #lowStock = inject(LowStock);

  /** All from the address, so they can be anything. */
  readonly search = input<string>();
  readonly low = input<string>();
  readonly page = input<string>();

  protected readonly pageSize = PAGE_SIZE;
  protected readonly columns = ['name', 'shelf', 'reserved', 'free', 'level'];
  protected readonly limit = this.#lowStock.limit;
  protected readonly isAdmin = computed(() => this.#session.user()?.role === 'ADMIN');
  protected readonly sort = signal<Sort>({ active: 'name', direction: 'asc' });

  protected readonly stock = resource({ loader: () => this.#api.invoke(getReservedInventory) });
  protected readonly items = lastValue(this.stock, () => 'stock');
  protected readonly error = computed(() => {
    const error = this.stock.error();
    return error && describeError(error);
  });

  protected readonly onlyLow = computed(() => this.low() === 'true');
  protected readonly matching = computed(() => {
    const search = (this.search() ?? '').toLowerCase();
    return (this.items() ?? []).filter(
      (item) =>
        item.name.toLowerCase().includes(search) &&
        (!this.onlyLow() || this.#lowStock.levelOf(item.quantityAvailable) !== 'enough'),
    );
  });
  readonly #sorted = computed(() => {
    const { active, direction } = this.sort();
    const compare = COMPARE[active] ?? byName;
    const sign = direction === 'desc' ? -1 : 1;
    return [...this.matching()].sort((a, b) => sign * compare(a, b) || byName(a, b));
  });
  /** The last page when there are fewer products than the address thinks. */
  protected readonly pageNumber = computed(() =>
    Math.min(toPageNumber(this.page()), Math.max(1, Math.ceil(this.matching().length / PAGE_SIZE))),
  );
  protected readonly shown = computed(() =>
    this.#sorted().slice((this.pageNumber() - 1) * PAGE_SIZE, this.pageNumber() * PAGE_SIZE),
  );

  protected searchFor(search: string): void {
    this.#filter({ search: search || null });
  }

  protected showOnlyLow(onlyLow: boolean): void {
    this.#filter({ low: onlyLow || null });
  }

  protected changeLimit(field: HTMLInputElement): void {
    if (!this.#lowStock.change(field.value)) {
      field.value = String(this.limit());
    }
  }

  #filter(queryParams: Params): void {
    void this.#router.navigate([], {
      queryParams: { ...queryParams, page: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
