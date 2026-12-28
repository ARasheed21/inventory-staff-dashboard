import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject } from 'rxjs';

import { provideApiConfiguration } from '../../api/api-configuration';
import { OrderResponse } from '../../api/models/order-response';
import { LiveOrders, LiveState } from '../../core/live/live-orders';
import fulfillmentRoutes from './fulfillment.routes';

const API = 'http://localhost:8080/api';
const LAMP = { productId: 'LAMP', productName: 'Desk lamp', sku: 'SKU-001', unitPrice: 10 };
const NOTEBOOK = { productId: 'NOTE', productName: 'Notebook', sku: 'SKU-014', unitPrice: 3 };

function order(id: string, status = 'PAID', items = [{ ...LAMP, quantity: 2 }]): OrderResponse {
  return {
    id,
    status,
    items,
    customerId: 'customer',
    currency: 'USD',
    totalAmount: 20,
    createdAt: '2026-12-28T09:12:00Z',
    reservedUntil: '2026-12-28T09:27:00Z',
    reservationSecondsRemaining: 0,
    shippingAddress: { street: 'Tahrir 1', city: 'Cairo', postalCode: '11511', country: 'EG' },
  };
}

const FIRST = '3f2a0000-aaaa';
const SECOND = '81cd0000-bbbb';

describe('Fulfillment', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const liveState = signal<LiveState>('offline');
  const changes = new Subject<string | null>();

  beforeEach(async () => {
    liveState.set('offline');
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'fulfillment', children: fulfillmentRoutes },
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
  const everything = () => document.body.textContent!.replace(/\s+/g, ' ');
  const address = () => TestBed.inject(Location).path();
  const listed = () =>
    [...page().querySelectorAll('mat-nav-list a')].map((a) => a.textContent!.trim());
  const find = (name: string, root: ParentNode = page()) =>
    [...root.querySelectorAll<HTMLElement>('a, button')].find((b) => b.textContent!.includes(name));
  const button = (name: string) => find(name) as HTMLButtonElement;
  const dialog = () => document.querySelector('mat-dialog-container');
  const see = (expected: string) => vi.waitFor(() => expect(text()).toContain(expected));
  const seeAnywhere = (expected: string) =>
    vi.waitFor(() => expect(everything()).toContain(expected));

  const request = (url: string, method = 'GET') =>
    vi.waitFor(() => http.expectOne({ url: `${API}${url}`, method }));
  const queueRequest = (status: string, index = 0) =>
    request(`/fulfillment/orders?status=${status}&page=${index}&size=20`);
  const orderRequest = (id: string) => request(`/fulfillment/orders/${id}`);

  function pageOf(orders: OrderResponse[], total = orders.length, index = 0) {
    return { content: orders, total, page: index, size: 20 };
  }

  async function openQueue(orders: OrderResponse[], total = orders.length): Promise<void> {
    await harness.navigateByUrl('/fulfillment');
    (await queueRequest('PAID')).flush(pageOf(orders, total));
    await vi.waitFor(() => expect(listed()).toHaveLength(orders.length));
  }

  async function openOrder(opened: OrderResponse): Promise<void> {
    await harness.navigateByUrl(`/fulfillment/${opened.id}`);
    (await queueRequest('PAID')).flush(pageOf([order(FIRST), order(SECOND)]));
    (await orderRequest(opened.id)).flush(opened);
    await vi.waitFor(() => expect(page().querySelector('h2')).toBeTruthy());
  }

  function tickAll(): void {
    page()
      .querySelectorAll<HTMLInputElement>('input[type=checkbox]')
      .forEach((box) => box.click());
  }

  async function press(name: string): Promise<void> {
    await vi.waitFor(() => expect(button(name).disabled).toBe(false));
    button(name).click();
    await vi.waitFor(() => expect(dialog()?.textContent).toContain('cannot be undone'));
  }

  async function confirm(name: string): Promise<void> {
    await press(name);
    find(name, dialog()!)!.click();
    await vi.waitFor(() => expect(dialog()).toBeNull());
  }

  describe('queue', () => {
    it('lists the paid orders as the server sorted them', async () => {
      await harness.navigateByUrl('/fulfillment');
      expect(page().querySelector('mat-progress-bar')).toBeTruthy();
      (await queueRequest('PAID')).flush(
        pageOf([
          order(FIRST, 'PAID', [
            { ...LAMP, quantity: 2 },
            { ...NOTEBOOK, quantity: 1 },
          ]),
          order(SECOND, 'PAID', [{ ...LAMP, quantity: 1 }]),
        ]),
      );

      await vi.waitFor(() => expect(listed()).toHaveLength(2));
      expect(listed()[0]).toContain('Order 3f2a0000');
      expect(listed()[0]).toContain('3 units');
      expect(listed()[1]).toContain('Order 81cd0000');
      expect(listed()[1]).toMatch(/1 unit\b/);
      expect(page().querySelector('mat-progress-bar')).toBeNull();
      expect(text()).toContain('Choose an order');
    });

    it('says so when there is nothing to ship', async () => {
      await openQueue([]);

      await see('No orders to ship');
    });

    it('opens the other lists, also from the address', async () => {
      await openQueue([order(FIRST)]);
      find('Shipped')!.click();
      (await queueRequest('SHIPPED')).flush(pageOf([order(SECOND, 'SHIPPED')]));
      await vi.waitFor(() => expect(listed()[0]).toContain('81cd0000'));
      expect(address()).toBe('/fulfillment?list=shipped');

      await harness.navigateByUrl('/fulfillment?list=delivered&page=2');
      (await queueRequest('DELIVERED', 1)).flush(pageOf([order(FIRST, 'DELIVERED')], 21, 1));
      await vi.waitFor(() => expect(listed()[0]).toContain('3f2a0000'));
    });

    it('never shows the orders of one list under the name of another', async () => {
      await openQueue([order(FIRST)]);
      find('Shipped')!.click();
      const shipped = await queueRequest('SHIPPED');

      expect(listed()).toEqual([]);
      shipped.flush(null, { status: 500, statusText: 'Error' });
      await see('Something went wrong on the server');
      expect(listed()).toEqual([]);
    });

    it.each(['0', '-1', 'x', '1.5'])('opens the first page for the page %s', async (number) => {
      await harness.navigateByUrl(`/fulfillment?list=nothing&page=${number}`);

      (await queueRequest('PAID')).flush(pageOf([]));
    });

    it('turns pages and keeps the open order', async () => {
      await harness.navigateByUrl(`/fulfillment/${FIRST}`);
      (await queueRequest('PAID')).flush(pageOf([order(FIRST)], 21));
      (await orderRequest(FIRST)).flush(order(FIRST));
      await vi.waitFor(() => expect(page().querySelector('mat-paginator')).toBeTruthy());
      page().querySelector<HTMLButtonElement>('button[aria-label="Next page"]')!.click();

      (await queueRequest('PAID', 1)).flush(pageOf([order(SECOND)], 21, 1));
      await vi.waitFor(() => expect(listed()[0]).toContain('81cd0000'));
      expect(address()).toBe(`/fulfillment/${FIRST}?page=2`);
    });

    it('leads back from a page that has become empty', async () => {
      await harness.navigateByUrl('/fulfillment?page=2');
      (await queueRequest('PAID', 1)).flush(pageOf([], 20, 1));
      await see('This page is empty now');
      find('Go to the first page')!.click();

      (await queueRequest('PAID')).flush(pageOf([order(FIRST)], 20));
      await vi.waitFor(() => expect(listed()).toHaveLength(1));
    });

    it('explains an error and tries again', async () => {
      await harness.navigateByUrl('/fulfillment');
      (await queueRequest('PAID')).error(new ProgressEvent('error'));
      await see('The server cannot be reached');
      button('Try again').click();

      (await queueRequest('PAID')).flush(pageOf([order(FIRST)]));
      await vi.waitFor(() => expect(listed()).toHaveLength(1));
      expect(text()).not.toContain('The server cannot be reached');
    });

    it('keeps the list while it refreshes, and when that fails', async () => {
      await openQueue([order(FIRST)]);
      button('Refresh').click();
      const refresh = await queueRequest('PAID');
      expect(listed()).toHaveLength(1);
      refresh.error(new ProgressEvent('error'));

      await see('The server cannot be reached');
      expect(listed()).toHaveLength(1);
    });

    it('ignores an older answer that arrives late', async () => {
      await openQueue([order(FIRST)]);
      button('Refresh').click();
      const older = await queueRequest('PAID');
      button('Refresh').click();
      (await queueRequest('PAID')).flush(pageOf([order(SECOND)]));
      older.flush(pageOf([order(FIRST), order(SECOND)]));

      await vi.waitFor(() => expect(listed()[0]).toContain('81cd0000'));
      await harness.fixture.whenStable();
      expect(listed()).toHaveLength(1);
    });
  });

  describe('live', () => {
    const saysLive = () =>
      [...page().querySelectorAll('header span')].some((span) => span.textContent === 'Live');

    it('shows a paid order that arrives, without a hand on the page', async () => {
      liveState.set('live');
      await openQueue([order(FIRST)]);
      changes.next(SECOND);
      const reload = await queueRequest('PAID');
      expect(listed()).toHaveLength(1);
      reload.flush(pageOf([order(FIRST), order(SECOND)]));

      await vi.waitFor(() => expect(listed()).toHaveLength(2));
      expect(listed()[1]).toContain('81cd0000');
    });

    it('loads once for many messages', async () => {
      await openQueue([order(FIRST)]);
      for (let i = 0; i < 10; i++) {
        changes.next(`order-${i}`);
      }

      // Fails when there is more than one
      (await queueRequest('PAID')).flush(pageOf([order(SECOND)]));
      await vi.waitFor(() => expect(listed()[0]).toContain('81cd0000'));
    });

    it('says how the connection is doing, and offers to refresh without one', async () => {
      liveState.set('connecting');
      await openQueue([order(FIRST)]);
      expect(text()).not.toContain('No live connection');
      expect(saysLive()).toBe(false);

      liveState.set('live');
      await vi.waitFor(() => expect(saysLive()).toBe(true));
      expect(button('Refresh')).toBeUndefined();

      liveState.set('offline');
      await see('No live connection. The queue loads every 30 seconds.');
      expect(saysLive()).toBe(false);
      expect(button('Refresh')).toBeTruthy();
    });

    it('shows that a colleague shipped the open order', async () => {
      await openOrder(order(FIRST));
      tickAll();
      changes.next(FIRST);
      (await queueRequest('PAID')).flush(pageOf([order(SECOND)]));
      (await orderRequest(FIRST)).flush(order(FIRST, 'SHIPPED'));

      await vi.waitFor(() => expect(button('Mark as delivered')).toBeTruthy());
    });

    it('does not load the open order when another one changes', async () => {
      await openOrder(order(FIRST));
      changes.next(SECOND);
      (await queueRequest('PAID')).flush(pageOf([order(FIRST)]));

      // http.verify() fails when the order was requested too
      await vi.waitFor(() => expect(listed()).toHaveLength(1));
    });

    it('keeps the ticks when the order is loaded again and still waits for shipping', async () => {
      await openOrder(order(FIRST));
      tickAll();
      await see('1 of 1 products packed');
      changes.next(null);
      (await queueRequest('PAID')).flush(pageOf([order(FIRST)]));
      const reload = await orderRequest(FIRST);
      expect(button('Mark as shipped').disabled).toBe(false);
      reload.flush(order(FIRST));

      await vi.waitFor(() => expect(page().querySelector('mat-progress-bar')).toBeNull());
      expect(text()).toContain('1 of 1 products packed');
    });

    it('stops loading when the page is left', async () => {
      await openQueue([order(FIRST)]);
      changes.next(SECOND);
      await harness.navigateByUrl('/elsewhere');

      expect(changes.observed).toBe(false);
    });
  });

  describe('order', () => {
    it('opens from the queue and shows what to pack and where it goes', async () => {
      await openQueue([order(FIRST)]);
      find('Order 3f2a0000')!.click();
      (await orderRequest(FIRST)).flush(order(FIRST));

      await see('Desk lamp');
      expect(text()).toContain('SKU-001');
      expect(text()).toContain('2 units');
      expect(text()).toContain('Tahrir 1');
      expect(text()).toContain('Cairo');
      expect(text()).toContain('11511');
      expect(text()).toContain('Egypt');
      expect(text()).toContain('Paid');
      expect(document.title).toBe('Order 3f2a0000');
      expect(page().querySelector('a[aria-current=page]')?.textContent).toContain('3f2a0000');
    });

    it('can be shipped once every product is ticked', async () => {
      const lines = [
        { ...LAMP, quantity: 2 },
        { ...NOTEBOOK, quantity: 1 },
      ];
      await openOrder(order(FIRST, 'PAID', lines));
      const boxes = page().querySelectorAll<HTMLInputElement>('input[type=checkbox]');
      expect(boxes).toHaveLength(2);
      expect(button('Mark as shipped').disabled).toBe(true);
      boxes[0].click();
      await see('1 of 2 products packed');
      expect(button('Mark as shipped').disabled).toBe(true);
      boxes[1].click();

      await vi.waitFor(() => expect(button('Mark as shipped').disabled).toBe(false));
      boxes[0].click();
      await vi.waitFor(() => expect(button('Mark as shipped').disabled).toBe(true));
    });

    it('sends nothing without a confirmation', async () => {
      await openOrder(order(FIRST));
      tickAll();
      await press('Mark as shipped');
      find('Cancel', dialog()!)!.click();

      await vi.waitFor(() => expect(dialog()).toBeNull());
      expect(text()).toContain('Paid');
    });

    it('ships, waits for the server, and then delivers', async () => {
      await openOrder(order(FIRST));
      tickAll();
      await confirm('Mark as shipped');
      const ship = await request(`/orders/${FIRST}/ship`, 'POST');
      await vi.waitFor(() => expect(button('Mark as shipped').disabled).toBe(true));
      expect(page().querySelector('app-status-label')!.textContent).toContain('Paid');
      ship.flush(order(FIRST, 'SHIPPED'));

      (await queueRequest('PAID')).flush(pageOf([order(SECOND)]));
      await seeAnywhere('Order 3f2a0000 is marked as shipped');
      expect(page().querySelector('app-status-label')!.textContent).toContain('Shipped');
      expect(page().querySelector('input[type=checkbox]')).toBeNull();
      await vi.waitFor(() => expect(listed()).toHaveLength(1));

      await confirm('Mark as delivered');
      (await request(`/orders/${FIRST}/deliver`, 'POST')).flush(order(FIRST, 'DELIVERED'));
      (await queueRequest('PAID')).flush(pageOf([order(SECOND)]));
      await seeAnywhere('Order 3f2a0000 is marked as delivered');
      expect(page().querySelector('app-status-label')!.textContent).toContain('Delivered');
      expect(button('Mark as')).toBeUndefined();
    });

    it('says so when a colleague was first, and shows the order as it is now', async () => {
      await openOrder(order(FIRST));
      tickAll();
      await confirm('Mark as shipped');
      (await request(`/orders/${FIRST}/ship`, 'POST')).flush(null, {
        status: 409,
        statusText: 'Conflict',
      });
      (await queueRequest('PAID')).flush(pageOf([order(SECOND)]));
      (await orderRequest(FIRST)).flush(order(FIRST, 'SHIPPED'));

      await seeAnywhere('Order 3f2a0000 was changed by someone else');
      await vi.waitFor(() => expect(button('Mark as delivered')).toBeTruthy());
    });

    it('can be tried again after an answer that did not arrive', async () => {
      await openOrder(order(FIRST));
      tickAll();
      await confirm('Mark as shipped');
      (await request(`/orders/${FIRST}/ship`, 'POST')).error(new ProgressEvent('error'));

      await seeAnywhere('Order 3f2a0000 could not be marked as shipped. The server cannot be');
      await vi.waitFor(() => expect(button('Mark as shipped').disabled).toBe(false));
    });

    it('does not touch the next order when the answer for the last one arrives', async () => {
      await openOrder(order(FIRST));
      tickAll();
      await confirm('Mark as shipped');
      const ship = await request(`/orders/${FIRST}/ship`, 'POST');
      find('Order 81cd0000')!.click();
      (await orderRequest(SECOND)).flush(order(SECOND, 'PAID', [{ ...NOTEBOOK, quantity: 4 }]));
      await see('Notebook');
      expect(page().querySelector<HTMLInputElement>('input[type=checkbox]')!.checked).toBe(false);
      ship.flush(order(FIRST, 'SHIPPED'));

      (await queueRequest('PAID')).flush(pageOf([order(SECOND)]));
      await seeAnywhere('Order 3f2a0000 is marked as shipped');
      expect(page().querySelector('h2')!.textContent).toContain('81cd0000');
      expect(page().querySelector('app-status-label')!.textContent).toContain('Paid');
    });

    it('closes the question when the page is left', async () => {
      await openOrder(order(FIRST));
      tickAll();
      await press('Mark as shipped');
      await TestBed.inject(Router).navigateByUrl('/elsewhere');

      await vi.waitFor(() => expect(dialog()).toBeNull());
    });

    it('explains an order that is not there', async () => {
      await harness.navigateByUrl('/fulfillment/nothing');
      (await queueRequest('PAID')).flush(pageOf([]));
      (await orderRequest('nothing')).flush(null, { status: 404, statusText: 'Not Found' });

      await see('This order does not exist or was never paid');
      expect(button('Try again')).toBeUndefined();
    });

    it('explains an error and tries again', async () => {
      await harness.navigateByUrl(`/fulfillment/${FIRST}`);
      (await queueRequest('PAID')).flush(pageOf([]));
      (await orderRequest(FIRST)).flush(null, { status: 500, statusText: 'Error' });
      await see('Something went wrong on the server');
      button('Try again').click();

      (await orderRequest(FIRST)).flush(order(FIRST));
      await see('Desk lamp');
    });
  });
});
