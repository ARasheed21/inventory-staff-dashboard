import { Component, inject, input } from '@angular/core';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { Router } from '@angular/router';

/** Turns the pages of a list. The page is in the address as `page`, and everything else there stays. */
@Component({
  selector: 'app-pages',
  imports: [MatPaginatorModule],
  template: `
    @if (total() > pageSize()) {
      <mat-paginator
        [length]="total()"
        [pageIndex]="page() - 1"
        [pageSize]="pageSize()"
        hidePageSize
        (page)="turnTo($event)"
        [attr.aria-label]="label()"
      />
    }
  `,
})
export class Pages {
  readonly #router = inject(Router);

  readonly label = input.required<string>();
  readonly total = input.required<number>();
  /** The first page is 1. */
  readonly page = input.required<number>();
  readonly pageSize = input.required<number>();

  protected turnTo({ pageIndex }: PageEvent): void {
    void this.#router.navigate([], {
      queryParams: { page: pageIndex > 0 ? pageIndex + 1 : null },
      queryParamsHandling: 'merge',
    });
  }
}
