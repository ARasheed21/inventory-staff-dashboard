import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject } from 'rxjs';

import { provideApiConfiguration } from '../../api/api-configuration';
import { AuditEntryResponse } from '../../api/models/audit-entry-response';
import { OrderPaymentResponse } from '../../api/models/order-payment-response';
import { OrderResponse } from '../../api/models/order-response';
import { LiveOrders, LiveState } from '../../core/live/live-orders';
import ordersRoutes from './orders.routes';

const API = 'http://localhost:8080/api';
const FIRST = '3f2a0000-aaaa';
const SECOND = '81cd0000-bbbb';
const ERROR = { status: 500, statusText: 'Error' };

function order(id: string, status = 'PAID'): OrderResponse {
  return {
    id,
    status,
    items: [
      { productId: 'LAMP', productName: 'Desk lamp', sku: 'SKU-001', unitPrice: 10.5, quantity: 2 },
      { productId: 'NOTE', productName: 'Notebook', sku: 'SKU-014', unitPrice: 3, quantity: 1 },
    ],
    customerId: 'mona',
    currency: 'USD',
    totalAmount: 24,
    createdAt: '2026-12-28T09:12:00',
    reservedUntil: '2026-12-28T09:27:00',
    reservationSecondsRemaining: 0,
    shippingAddress: { street: 'Tahrir 1', city: 'Cairo', postalCode: '11511', country: 'EG' },
  };
}

/** A payment with these transactions, each as succeeded or not and what became of its refund. */
function payment(
  id: string,
  status: OrderPaymentResponse['status'],
  ...results: [
    succeeded: boolean,
    refundStatus: 'NONE' | 'DUE' | 'REQUESTED' | 'REFUNDED' | 'STUCK',
  ][]
): OrderPaymentResponse {
  return {
    id,
    status,
    amount: 24,
    currency: 'EGP',
    startedAt: '2026-12-28T09:13:00',
    transactions: results.map(([succeeded, refundStatus], i) => ({
      id: `${id}-${i + 1}`,
      succeeded,
      amount: 24,
      currency: 'EGP',
      refundStatus,
      createdAt: `2026-12-28T09:1${i + 4}:00`,
    })),
  };
}

/** The history of an order that got these statuses, each from somebody else. */
function historyOf(...steps: [status: string, author?: string][]): AuditEntryResponse[] {
  return steps.map(([status, author], i) => ({
    revision: i + 1,
    timestamp: new Date(2026, 11, 28, 9, 12 + i, 5).getTime(),
    author,
    revisionType: i ? 'MOD' : 'ADD',
    snapshot: { status },
    previous: i ? { status: steps[i - 1][0] } : undefined,
  }));
}

describe('Orders', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const liveState = signal<LiveState>('live');
  const changes = new Subject<string | null>();

  beforeEach(async () => {
    liveState.set('live');
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'orders', children: ordersRoutes },
            { path: 'elsewhere', children: [] },
          ],
          withComponentInputBinding(),
        ),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(API),
        { provide: LiveOrders, useValue: { state: liveState, changes } },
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

  describe('list', () => {
    const rows = () =>
      [...page().querySelectorAll('tbody tr')].map((row) =>
        row.textContent!.replace(/\s+/g, ' ').trim(),
      );
    const answer = (content: OrderResponse[], total = content.length, index = 0) => ({
      content,
      total,
      page: index,
      size: 20,
    });

    async function open(url = '/orders', query = 'page=0&size=20', content = [order(FIRST)]) {
      await harness.navigateByUrl(url);
      (await request(`/orders?${query}`)).flush(answer(content));
      await vi.waitFor(() => expect(rows()).toHaveLength(content.length));
    }

    it('shows who ordered, when, how much, and the status', async () => {
      await harness.navigateByUrl('/orders');
      expect(page().querySelector('mat-progress-bar')).toBeTruthy();
      (await request('/orders?page=0&size=20')).flush(
        answer([order(FIRST), order(SECOND, 'PENDING')]),
      );

      await vi.waitFor(() => expect(rows()).toHaveLength(2));
      expect(rows()[0]).toMatch(/Order 3f2a0000 ?mona ?Dec 28, 2026, 09:12 ?3 ?\$24\.00 ?Paid/);
      expect(rows()[1]).toContain('Waiting for payment');
      expect(page().querySelector('mat-progress-bar')).toBeNull();
    });

    it('filters by status and customer, from the address', async () => {
      await open(
        '/orders?status=shipped&customer=mona&page=2',
        'customerId=mona&status=SHIPPED&page=1&size=20',
      );

      expect(page().querySelector('mat-select')!.textContent).toContain('Shipped');
      expect(page().querySelector<HTMLInputElement>('input[type=search]')!.value).toBe('mona');
    });

    it('puts a chosen status into the address and starts at the first page', async () => {
      await open('/orders?customer=mona&page=2', 'customerId=mona&page=1&size=20');
      page().querySelector<HTMLElement>('mat-select')!.click();
      const option = await vi.waitFor(() => {
        const found = [...document.querySelectorAll<HTMLElement>('mat-option')].find((o) =>
          o.textContent!.includes('Cancelled'),
        );
        expect(found).toBeTruthy();
        return found!;
      });
      option.click();

      (await request('/orders?customerId=mona&status=CANCELLED&page=0&size=20')).flush(answer([]));
      await see('No orders match');
      expect(rows()).toEqual([]);
      expect(address()).toBe('/orders?customer=mona&status=cancelled');
    });

    it('puts a typed customer into the address, and explains why nothing matches', async () => {
      await open();
      const field = page().querySelector<HTMLInputElement>('input[type=search]')!;
      field.value = 'mon';
      field.dispatchEvent(new Event('input'));

      (await request('/orders?customerId=mon&page=0&size=20')).flush(answer([]));
      await see('The username must be complete');
      expect(address()).toBe('/orders?customer=mon');
    });

    it('ignores a status that does not exist', async () => {
      await open('/orders?status=lost');

      expect(page().querySelector('mat-select')!.textContent).toContain('All statuses');
    });

    it('turns pages and keeps the filter', async () => {
      await harness.navigateByUrl('/orders?status=paid');
      (await request('/orders?status=PAID&page=0&size=20')).flush(answer([order(FIRST)], 21));
      await vi.waitFor(() =>
        page().querySelector<HTMLElement>('button[aria-label="Next page"]')!.click(),
      );

      (await request('/orders?status=PAID&page=1&size=20')).flush(answer([order(SECOND)], 21, 1));
      await vi.waitFor(() => expect(rows()[0]).toContain('81cd0000'));
      expect(address()).toBe('/orders?status=paid&page=2');
    });

    it('leads back from a page that has become empty', async () => {
      await open('/orders?page=2', 'page=1&size=20', []);
      await see('This page is empty now');
      find('Go to the first page').click();

      (await request('/orders?page=0&size=20')).flush(answer([order(FIRST)]));
      await vi.waitFor(() => expect(rows()).toHaveLength(1));
    });

    it('says so when there are no orders', async () => {
      await open('/orders', 'page=0&size=20', []);

      await see('There are no orders yet');
    });

    it('explains an error and tries again', async () => {
      await harness.navigateByUrl('/orders');
      (await request('/orders?page=0&size=20')).flush(null, ERROR);
      await see('Something went wrong on the server');
      find('Try again').click();

      (await request('/orders?page=0&size=20')).flush(answer([order(FIRST)]));
      await vi.waitFor(() => expect(rows()).toHaveLength(1));
      expect(text()).not.toContain('Something went wrong');
    });

    it('loads again when any order changes, and keeps the list meanwhile', async () => {
      await open();
      changes.next(SECOND);
      changes.next(FIRST);
      const reload = await request('/orders?page=0&size=20');
      expect(rows()).toHaveLength(1);
      reload.flush(answer([order(SECOND, 'PENDING'), order(FIRST, 'SHIPPED')]));

      await vi.waitFor(() => expect(rows()).toHaveLength(2));
      expect(rows()[1]).toContain('Shipped');
    });

    it('says so without a live connection, and stops listening when it is left', async () => {
      liveState.set('offline');
      await open();
      await see('No live connection. The list loads every 30 seconds.');
      find('Refresh').click();
      (await request('/orders?page=0&size=20')).flush(answer([order(FIRST)]));

      await harness.navigateByUrl('/elsewhere');
      expect(changes.observed).toBe(false);
    });
  });

  describe('order', () => {
    const entries = () =>
      [...page().querySelectorAll('app-history li')].map((li) =>
        li.textContent!.replace(/\s+/g, ' ').trim(),
      );
    const orderRequest = () => request(`/orders/${FIRST}`);
    const historyRequest = () => request(`/admin/audit/orders/${FIRST}`);
    const paymentsRequest = () => request(`/admin/orders/${FIRST}/payments`);
    const payments = () =>
      [...page().querySelectorAll('app-order-payments li')].map((li) =>
        li.textContent!.replace(/\s+/g, ' ').trim(),
      );

    async function open(
      opened = order(FIRST),
      history = historyOf(['PENDING', 'mona']),
      paid: OrderPaymentResponse[] = [],
    ) {
      await harness.navigateByUrl(`/orders/${opened.id}`);
      (await orderRequest()).flush(opened);
      (await historyRequest()).flush(history);
      (await paymentsRequest()).flush(paid);
      await vi.waitFor(() => expect(entries()).toHaveLength(history.length));
    }

    it('shows items, totals, customer and address', async () => {
      await open();

      expect(document.title).toBe('Order 3f2a0000');
      const items = [...page().querySelectorAll('tbody tr')].map((row) => row.textContent);
      expect(items[0]).toMatch(/Desk lamp\s*2\s*\$10\.50\s*\$21\.00/);
      expect(items[1]).toMatch(/Notebook\s*1\s*\$3\.00\s*\$3\.00/);
      expect(page().querySelector('tfoot')!.textContent).toContain('$24.00');
      expect(find('mona').getAttribute('href')).toBe('/orders?customer=mona');
      expect(text()).toContain('Tahrir 1');
      expect(text()).toContain('Egypt');
      expect(text()).not.toContain('Reserved until');
    });

    it('shows who changed the status, when, and from what to what', async () => {
      await open(
        order(FIRST, 'SHIPPED'),
        historyOf(['PENDING', 'mona'], ['PAID', 'mona'], ['SHIPPED', 'sam']),
      );

      expect(entries()).toEqual([
        expect.stringMatching(/^mona ?Dec 28, 2026, 09:12:05 ?Placed ?Status: Waiting for payment/),
        expect.stringMatching(/^mona ?Dec 28, 2026, 09:13:05 ?Status: Waiting for payment → Paid/),
        expect.stringMatching(/^sam ?Dec 28, 2026, 09:14:05 ?Status: Paid → Shipped/),
      ]);
    });

    it('names changes that nobody made, and authors that nobody knows', async () => {
      await open(order(FIRST, 'CANCELLED'), historyOf(['PENDING'], ['CANCELLED', 'system']));

      expect(entries()[0]).toContain('Unknown');
      expect(entries()[1]).toContain('Automatic');
    });

    it('shows what was paid, declined and given back', async () => {
      await open(order(FIRST), undefined, [
        payment('p1', 'ABANDONED'),
        payment('p2', 'SUCCEEDED', [false, 'NONE'], [true, 'NONE']),
        payment('p3', 'SUCCEEDED', [true, 'REFUNDED']),
      ]);

      expect(payments()).toEqual([
        expect.stringMatching(/^EGP.?24\.00 ?Dec 28, 2026, 09:13 ?Never finished$/),
        expect.stringMatching(
          /^EGP.?24\.00 ?Dec 28, 2026, 09:14 ?Declined ?Paymob transaction p2-1$/,
        ),
        expect.stringMatching(/Paid for this order ?Paymob transaction p2-2$/),
        expect.stringMatching(/Refunded ?Paymob transaction p3-1$/),
      ]);
      expect(page().querySelector('.problem')).toBeNull();
    });

    it.each([
      ['DUE', 'will be refunded'],
      ['REQUESTED', 'not confirmed yet'],
    ] as const)('says how far a refund is: %s', async (status, expected) => {
      await open(order(FIRST), undefined, [payment('p1', 'SUCCEEDED', [true, status])]);

      expect(payments()[0]).toContain(expected);
    });

    it('asks for help when a refund did not work', async () => {
      await open(order(FIRST), undefined, [payment('p1', 'SUCCEEDED', [true, 'STUCK'])]);

      expect(page().querySelector('.problem')!.textContent).toContain('Paymob’s dashboard');
    });

    it('says so when nobody started to pay', async () => {
      await open();

      expect(text()).toContain('Nobody started to pay');
    });

    it('shows the order when only its payments fail, and tries again', async () => {
      await harness.navigateByUrl(`/orders/${FIRST}`);
      (await orderRequest()).flush(order(FIRST));
      (await historyRequest()).flush([]);
      (await paymentsRequest()).flush(null, ERROR);
      await see('Something went wrong on the server');
      expect(text()).toContain('Desk lamp');
      find('Try again').click();

      (await orderRequest()).flush(order(FIRST));
      (await historyRequest()).flush([]);
      (await paymentsRequest()).flush([payment('p1', 'STARTED')]);
      await see('no money arrived yet');
    });

    it('says who receives the order', async () => {
      const opened = order(FIRST);
      opened.shippingAddress.recipientName = 'Mona Ali';
      opened.shippingAddress.phone = '+201001234567';
      await open(opened);

      expect(page().querySelector('address')!.textContent).toMatch(
        /Mona Ali.*Tahrir 1.*\+201001234567/s,
      );
    });

    it('says until when an unpaid order is reserved', async () => {
      await open(order(FIRST, 'PENDING'));

      expect(text()).toMatch(/Reserved until ?Dec 28, 2026, 09:27/);
      expect(find('Open in the order queue')).toBeUndefined();
    });

    it.each([
      ['PAID', `/fulfillment/${FIRST}`],
      ['SHIPPED', `/fulfillment/${FIRST}?list=shipped`],
    ])('leads to a %s order in the queue', async (status, link) => {
      await open(order(FIRST, status));

      expect(find('Open in the order queue').getAttribute('href')).toBe(link);
    });

    it('leads back to the same list', async () => {
      await harness.navigateByUrl(`/orders/${FIRST}?status=paid&page=3`);
      (await orderRequest()).flush(order(FIRST));
      (await historyRequest()).flush([]);
      (await paymentsRequest()).flush([]);

      await see('There is no history of this order');
      expect(find('Back to all orders').getAttribute('href')).toBe('/orders?status=paid&page=3');
    });

    it('follows its own order live, and no other', async () => {
      await open();
      changes.next(FIRST);
      (await orderRequest()).flush(order(FIRST, 'SHIPPED'));
      (await historyRequest()).flush(historyOf(['PAID', 'mona'], ['SHIPPED', 'sam']));
      (await paymentsRequest()).flush([]);
      await vi.waitFor(() => expect(entries()).toHaveLength(2));
      expect(page().querySelector('app-status-label')!.textContent).toContain('Shipped');

      vi.useFakeTimers();
      try {
        changes.next(SECOND);
        // http.verify() fails when something was requested
        await vi.advanceTimersByTimeAsync(1000);
      } finally {
        vi.useRealTimers();
      }
    });

    it('explains an order that does not exist', async () => {
      await harness.navigateByUrl(`/orders/${FIRST}`);
      const missing = { status: 404, statusText: 'Not Found' };
      (await orderRequest()).flush(null, missing);
      (await historyRequest()).flush(null, missing);
      (await paymentsRequest()).flush(null, missing);

      await see('This order does not exist');
      expect(find('Try again')).toBeUndefined();
    });

    it('shows the order when only its history fails, and tries again', async () => {
      await harness.navigateByUrl(`/orders/${FIRST}`);
      (await orderRequest()).flush(order(FIRST));
      (await historyRequest()).flush(null, ERROR);
      (await paymentsRequest()).flush([]);
      await see('Something went wrong on the server');
      expect(text()).toContain('Desk lamp');
      find('Try again').click();

      (await orderRequest()).flush(order(FIRST));
      (await historyRequest()).flush(historyOf(['PENDING', 'mona']));
      (await paymentsRequest()).flush([]);
      await vi.waitFor(() => expect(entries()).toHaveLength(1));
    });
  });
});
