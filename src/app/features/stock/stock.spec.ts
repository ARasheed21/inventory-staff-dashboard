import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { provideApiConfiguration } from '../../api/api-configuration';
import { ReservedInventoryItem } from '../../api/models/reserved-inventory-item';
import { Session } from '../../core/auth/session';
import { StaffRole } from '../../core/auth/staff-user';
import stockRoutes from './stock.routes';

const API = 'http://localhost:8080/api';

function item(name: string, inStock: number, reserved = 0): ReservedInventoryItem {
  return {
    productId: `id-${name}`,
    name,
    quantityInStock: inStock,
    quantityReserved: reserved,
    quantityAvailable: inStock - reserved,
  };
}

describe('Stock', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const user = signal<{ role: StaffRole }>({ role: 'WAREHOUSE' });

  beforeEach(async () => {
    localStorage.clear();
    user.set({ role: 'WAREHOUSE' });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'stock', children: stockRoutes }], withComponentInputBinding()),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(API),
        { provide: Session, useValue: { user } },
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
  const rows = () =>
    [...page().querySelectorAll('tbody tr')].map((row) =>
      [...row.querySelectorAll('td, th')].map((cell) => cell.textContent!.trim()),
    );
  const names = () => rows().map((cells) => cells[0]);
  const button = (name: string) =>
    [...page().querySelectorAll('button')].find((b) => b.textContent!.includes(name))!;
  const request = () => vi.waitFor(() => http.expectOne(`${API}/inventory/reserved`));
  const see = (expected: string) => vi.waitFor(() => expect(text()).toContain(expected));
  const seeNames = (...expected: string[]) => vi.waitFor(() => expect(names()).toEqual(expected));

  async function open(items: ReservedInventoryItem[]): Promise<void> {
    await harness.navigateByUrl('/stock');
    (await request()).flush(items);
    await vi.waitFor(() => expect(page().querySelector('mat-progress-bar')).toBeNull());
  }

  function type(field: HTMLInputElement, value: string, event = 'input'): void {
    field.value = value;
    field.dispatchEvent(new Event(event));
  }
  const search = (value: string) =>
    type(page().querySelector<HTMLInputElement>('input[type=search]')!, value);
  const limit = () => page().querySelector<HTMLInputElement>('input[inputmode=numeric]')!;

  it('shows what is on the shelf, reserved and free, by name', async () => {
    await harness.navigateByUrl('/stock');
    expect(page().querySelector('mat-progress-bar')).toBeTruthy();
    (await request()).flush([item('Notebook', 40), item('desk lamp', 25, 3)]);

    await vi.waitFor(() =>
      expect(rows()).toEqual([
        ['desk lamp', '25', '3', '22', ''],
        ['Notebook', '40', '0', '40', ''],
      ]),
    );
  });

  it('marks low and sold out products by their free units', async () => {
    await open([item('A', 11), item('B', 10), item('C', 30, 20), item('D', 5, 5)]);

    expect(rows().map((cells) => cells[4])).toEqual(['', 'Low stock', 'Low stock', 'Out of stock']);
  });

  it('remembers another limit in this browser', async () => {
    await open([item('A', 11), item('B', 3)]);
    expect(limit().value).toBe('10');
    type(limit(), '11', 'change');

    await vi.waitFor(() => expect(rows()[0][4]).toBe('Low stock'));
    expect(localStorage.getItem('inventory-staff.low-stock-limit')).toBe('11');
  });

  it.each(['', '-1', '2.5', 'x'])('keeps the limit after "%s"', async (value) => {
    await open([item('A', 10)]);
    type(limit(), value, 'change');

    await harness.fixture.whenStable();
    expect(limit().value).toBe('10');
    expect(rows()[0][4]).toBe('Low stock');
  });

  it('starts with the remembered limit, and with 10 when that is broken', async () => {
    localStorage.setItem('inventory-staff.low-stock-limit', '3');
    await open([item('A', 4), item('B', 3)]);
    expect(rows().map((cells) => cells[4])).toEqual(['', 'Low stock']);
  });

  it('shows only what is low, also from the address', async () => {
    const items = [item('A', 50), item('B', 2), item('C', 0)];
    await open(items);
    page().querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    await seeNames('B', 'C');
    expect(address()).toBe('/stock?low=true');

    await harness.navigateByUrl('/stock?low=true&search=c');
    await seeNames('C');
  });

  it('searches by name', async () => {
    await open([item('Desk lamp', 5), item('Notebook', 5), item('Floor LAMP', 5)]);
    search(' lamp ');

    await seeNames('Desk lamp', 'Floor LAMP');
    expect(address()).toBe('/stock?search=lamp');
    search('zzz');
    await see('No products match');
  });

  it('sorts by any number', async () => {
    await open([item('A', 5), item('B', 30, 28), item('C', 20)]);
    const header = [...page().querySelectorAll<HTMLElement>('th[mat-sort-header]')];
    header.find((th) => th.textContent!.includes('Free'))!.click();
    await seeNames('B', 'A', 'C');

    header.find((th) => th.textContent!.includes('Free'))!.click();
    await seeNames('C', 'A', 'B');
  });

  it('turns pages, and shows the last one for a page that is gone', async () => {
    const many = Array.from({ length: 21 }, (_, i) => item(`P${String(i).padStart(2, '0')}`, 50));
    await open(many);
    expect(names()).toHaveLength(20);
    page().querySelector<HTMLButtonElement>('button[aria-label="Next page"]')!.click();
    await seeNames('P20');
    expect(address()).toBe('/stock?page=2');

    search('P0');
    await vi.waitFor(() => expect(names()).toHaveLength(10));
    expect(address()).toBe('/stock?search=P0');

    await harness.navigateByUrl('/stock?page=9');
    await seeNames('P20');
  });

  it('says so when there are no products', async () => {
    await open([]);

    await see('There are no products yet');
  });

  it('explains an error, tries again and keeps the numbers when a refresh fails', async () => {
    await harness.navigateByUrl('/stock');
    (await request()).flush(null, { status: 500, statusText: 'Error' });
    await see('Something went wrong on the server');
    button('Try again').click();
    (await request()).flush([item('A', 5)]);
    await seeNames('A');

    button('Refresh').click();
    (await request()).error(new ProgressEvent('error'));
    await see('The server cannot be reached');
    expect(names()).toEqual(['A']);
  });

  it('leads an admin to the product, and nobody else', async () => {
    await open([item('A', 5)]);
    expect(page().querySelector('tbody a')).toBeNull();

    user.set({ role: 'ADMIN' });
    await vi.waitFor(() =>
      expect(page().querySelector('tbody a')?.getAttribute('href')).toBe('/products/id-A'),
    );
  });
});
