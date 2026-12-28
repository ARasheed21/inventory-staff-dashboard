import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { provideApiConfiguration } from '../../api/api-configuration';
import { AuditEntryResponse } from '../../api/models/audit-entry-response';
import productsRoutes from './products.routes';

const API = 'http://localhost:8080/api';

const LAMP = {
  name: 'Desk lamp',
  description: 'Warm light',
  category: 'Lighting',
  price: 45.5,
  currency: 'USD',
  quantityInStock: 25,
  quantityReserved: 0,
};

function change(
  revision: number,
  snapshot: object,
  previous?: object,
  author = 'admin',
): AuditEntryResponse {
  return {
    revision,
    timestamp: new Date(2026, 11, 28, 9, revision).getTime(),
    author,
    revisionType: previous ? 'MOD' : 'ADD',
    snapshot,
    previous,
  };
}

describe('Product history', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [{ path: 'products', children: productsRoutes }],
          withComponentInputBinding(),
        ),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(API),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    harness.fixture.autoDetectChanges();
  });

  afterEach(() => http.verify());

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const text = () => page().textContent!.replace(/\s+/g, ' ');
  const address = () => TestBed.inject(Location).path();
  const find = (name: string) =>
    [...page().querySelectorAll<HTMLElement>('a, button')].find(
      (b) => b.textContent!.trim() === name,
    )!;
  const see = (expected: string) => vi.waitFor(() => expect(text()).toContain(expected));
  const request = (url: string) => vi.waitFor(() => http.expectOne(`${API}${url}`));
  const historyRequest = (index = 0) => request(`/admin/audit/products/lamp?page=${index}&size=20`);
  /** The changes in each entry, without who and when. */
  const entries = () =>
    [...page().querySelectorAll('app-history li')].map((li) =>
      [...li.querySelectorAll('p:not(.when)')].map((p) =>
        p.textContent!.replace(/\s+/g, ' ').trim(),
      ),
    );

  async function open(content: AuditEntryResponse[], total = content.length, url = '') {
    await harness.navigateByUrl(`/products/lamp/history${url}`);
    (await request('/products/lamp')).flush({ name: 'Desk lamp' });
    (await historyRequest()).flush({ content, total, page: 0, size: 20 });
    await vi.waitFor(() => expect(entries()).toHaveLength(content.length));
  }

  it('shows what a sale and an edit changed, and nothing else', async () => {
    const reserved = { ...LAMP, quantityReserved: 2 };
    const paid = { ...LAMP, quantityInStock: 23 };
    const edited = { ...paid, price: 40, category: null };
    await open([
      change(4, edited, paid),
      change(3, paid, reserved, 'mona'),
      change(2, reserved, LAMP, 'mona'),
    ]);

    await see('History of Desk lamp');
    expect(entries()).toEqual([
      ['Price: $45.50 → $40.00', 'Category: Lighting → nothing'],
      ['Units on the shelf: 25 → 23', 'Reserved: 2 → 0'],
      ['Reserved: 0 → 2'],
    ]);
    expect(text()).toMatch(/mona ?Dec 28, 2026, 09:03:00/);
  });

  it('shows with which values a product was added', async () => {
    await open([change(1, { ...LAMP, category: null })]);

    expect(entries()).toEqual([
      [
        'Added',
        'Units on the shelf: 25',
        'Reserved: 0',
        'Name: Desk lamp',
        'Price: $45.50',
        'Description: Warm light',
      ],
    ]);
  });

  it('does not call the oldest entry an addition when the history began later', async () => {
    await open([{ ...change(1, LAMP), revisionType: 'MOD' }]);

    expect(entries()[0][0]).toBe('Oldest known change');
  });

  it('says so when something changed that is not shown', async () => {
    await open([change(2, LAMP, LAMP)]);

    expect(entries()).toEqual([['Changed something that is not shown here']]);
  });

  it('turns its pages without losing the page of the product list', async () => {
    await open([change(2, LAMP, LAMP)], 21, '?search=la&page=3');
    page().querySelector<HTMLElement>('button[aria-label="Next page"]')!.click();
    (await historyRequest(1)).flush({ content: [change(1, LAMP)], total: 21, page: 1, size: 20 });

    await vi.waitFor(() => expect(entries()[0][0]).toBe('Added'));
    expect(address()).toBe('/products/lamp/history?search=la&page=3&historyPage=2');
    expect(find('Back to the product').getAttribute('href')).toBe(
      '/products/lamp?search=la&page=3',
    );
  });

  it('leads back from an empty page', async () => {
    await harness.navigateByUrl('/products/lamp/history?historyPage=9');
    (await request('/products/lamp')).flush({ name: 'Desk lamp' });
    (await historyRequest(8)).flush({ content: [], total: 1, page: 8, size: 20 });
    await see('This page is empty');
    find('Go to the first page').click();

    (await historyRequest()).flush({ content: [change(1, LAMP)], total: 1, page: 0, size: 20 });
    await vi.waitFor(() => expect(entries()).toHaveLength(1));
  });

  it('works without the name, explains an error and tries again', async () => {
    await harness.navigateByUrl('/products/lamp/history');
    (await request('/products/lamp')).error(new ProgressEvent('error'));
    (await historyRequest()).error(new ProgressEvent('error'));
    await see('The server cannot be reached');
    find('Try again').click();

    (await historyRequest()).flush({ content: [change(1, LAMP)], total: 1, page: 0, size: 20 });
    await vi.waitFor(() => expect(entries()).toHaveLength(1));
    expect(text()).not.toContain('cannot be reached');
  });

  it('explains a product that does not exist', async () => {
    await harness.navigateByUrl('/products/lamp/history');
    const missing = { status: 404, statusText: 'Not Found' };
    (await request('/products/lamp')).flush(null, missing);
    (await historyRequest()).flush(null, missing);

    await see('This product does not exist');
    expect(find('Try again')).toBeUndefined();
  });
});
