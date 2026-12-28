import { Location } from '@angular/common';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NEVER } from 'rxjs';

import { App } from './app';
import { appConfig } from './app.config';
import { StoredLogin } from './core/auth/stored-login';
import { LiveOrders } from './core/live/live-orders';

const API = 'http://localhost:8080/api';
const TOKENS = { accessToken: 'access', refreshToken: 'refresh-1', expiresIn: 900 };

/** The whole app with its real routes. Only the server is replaced. */
describe('App', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<App>;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        ...appConfig.providers,
        provideHttpClientTesting(),
        { provide: LiveOrders, useValue: { state: () => 'connecting', changes: NEVER } },
      ],
    });
  });

  afterEach(() => http.verify());

  const page = () => fixture.nativeElement as HTMLElement;
  const heading = () => page().querySelector('h1')?.textContent?.trim();
  const menu = () =>
    [...page().querySelectorAll('nav[aria-label=Main] a')].map((a) => a.textContent?.trim());
  const address = () => TestBed.inject(Location).path();
  const button = (name: string) =>
    [...page().querySelectorAll('button')].find((b) => b.textContent?.includes(name))!;

  async function request(path: string) {
    return vi.waitFor(() => http.expectOne(`${API}${path}`));
  }

  function profile(role: string) {
    return { userId: 'u-1', username: 'sam', email: 'sam@example.com', roles: [`ROLE_${role}`] };
  }

  function startAt(url: string): void {
    fixture = TestBed.createComponent(App);
    http = TestBed.inject(HttpTestingController);
    fixture.autoDetectChanges();
    void TestBed.inject(Router).navigateByUrl(url);
  }

  async function startSignedInAt(url: string, role: string): Promise<void> {
    localStorage.setItem(
      'inventory-staff.login',
      JSON.stringify({ userId: 'u-1', refreshToken: 'refresh-0' }),
    );
    startAt(url);
    (await request('/auth/refresh')).flush(TOKENS);
    (await request('/auth/me')).flush(profile(role));
    await vi.waitFor(() => expect(heading()).toBeTruthy());
  }

  async function answerQueue(): Promise<void> {
    (await request('/fulfillment/orders?status=PAID&page=0&size=20')).flush({
      content: [],
      total: 0,
      page: 0,
      size: 20,
    });
  }

  async function answerProducts(): Promise<void> {
    (await request('/products/categories')).flush([]);
    (await request('/products?page=0&size=20')).flush({ content: [], total: 0, page: 0, size: 20 });
  }

  async function answerStock(): Promise<void> {
    (await request('/inventory/reserved')).flush([]);
  }

  async function enter(username: string, password: string): Promise<void> {
    const values = [username, password];
    await vi.waitFor(() => expect(page().querySelectorAll('input')).toHaveLength(2));
    page()
      .querySelectorAll('input')
      .forEach((input, i) => {
        input.value = values[i];
        input.dispatchEvent(new Event('input'));
      });
    button('Log in').click();
  }

  it('asks for a login and then opens the page that was wanted', async () => {
    startAt('/products');
    await vi.waitFor(() => expect(address()).toBe('/login?returnUrl=%2Fproducts'));
    await enter(' sam ', 'secret');
    const login = await request('/auth/login');
    expect(login.request.body).toEqual({ username: 'sam', password: 'secret' });
    login.flush(TOKENS);
    (await request('/auth/me')).flush(profile('ADMIN'));

    await vi.waitFor(() => expect(heading()).toBe('Products'));
    expect(address()).toBe('/products');
    expect(document.title).toBe('Products · Inventory staff');
    await answerProducts();
  });

  it('shows a warehouse worker the order queue and only their pages', async () => {
    await startSignedInAt('/', 'WAREHOUSE');
    await answerQueue();

    expect(heading()).toBe('Order queue');
    expect(menu()).toEqual(['Order queue', 'Stock']);
    expect(
      page().querySelector('nav[aria-label=Main] a[aria-current=page]')?.textContent,
    ).toContain('Order queue');
    expect(page().querySelector('mat-toolbar')?.textContent).toContain('sam');
    expect(page().querySelector('mat-toolbar')?.textContent).toContain('Warehouse');
  });

  it('shows an admin every page', async () => {
    await startSignedInAt('/', 'ADMIN');
    await answerQueue();

    expect(menu()).toEqual(['Order queue', 'Stock', 'Products', 'All orders']);
  });

  it.each(['/products', '/orders'])('refuses %s to a warehouse worker', async (url) => {
    await startSignedInAt(url, 'WAREHOUSE');

    expect(heading()).toBe('No access');
    expect(address()).toBe(url);
  });

  it('refuses a page that was wanted before the login, at its address', async () => {
    startAt('/products');
    await enter('sam', 'secret');
    (await request('/auth/login')).flush(TOKENS);
    (await request('/auth/me')).flush(profile('WAREHOUSE'));

    await vi.waitFor(() => expect(heading()).toBe('No access'));
    expect(address()).toBe('/products');
  });

  it('says so when there is no such page', async () => {
    await startSignedInAt('/nothing', 'ADMIN');

    expect(heading()).toBe('Page not found');
  });

  it('skips the login page for someone who is logged in', async () => {
    await startSignedInAt('/login', 'WAREHOUSE');
    await answerQueue();

    expect(heading()).toBe('Order queue');
  });

  it('logs out without remembering the page', async () => {
    await startSignedInAt('/stock', 'WAREHOUSE');
    await answerStock();
    button('Log out').click();
    (await request('/auth/logout')).flush(null);

    await vi.waitFor(() => expect(address()).toBe('/login'));
    await vi.waitFor(() => expect(heading()).toBe('Inventory staff'));
    expect(page().textContent).not.toContain('Your login has ended');
  });

  it('leads back to the page after a logout in another tab', async () => {
    await startSignedInAt('/products', 'WAREHOUSE');
    TestBed.inject(StoredLogin).clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));

    await vi.waitFor(() => expect(address()).toBe('/login?returnUrl=%2Fproducts'));
  });

  it('explains why a login is needed again', async () => {
    localStorage.setItem(
      'inventory-staff.login',
      JSON.stringify({ userId: 'u-1', refreshToken: 'old' }),
    );
    startAt('/stock');
    (await request('/auth/refresh')).flush(null, { status: 401, statusText: 'Unauthorized' });

    await vi.waitFor(() => expect(page().textContent).toContain('Your login has ended'));
    expect(address()).toBe('/login?returnUrl=%2Fstock');
  });

  it('waits for an unreachable server and then opens the page', async () => {
    localStorage.setItem(
      'inventory-staff.login',
      JSON.stringify({ userId: 'u-1', refreshToken: 'refresh-0' }),
    );
    startAt('/stock');
    (await request('/auth/refresh')).error(new ProgressEvent('error'));
    await vi.waitFor(() => expect(heading()).toBe('The server cannot be reached'));

    button('Try again').click();
    (await request('/auth/refresh')).flush(TOKENS);
    (await request('/auth/me')).flush(profile('WAREHOUSE'));
    await vi.waitFor(() => expect(heading()).toBe('Stock'));
    await answerStock();
  });

  describe('login page', () => {
    beforeEach(() => startAt('/login'));

    it('names missing fields and sends nothing', async () => {
      await enter('', '');

      await vi.waitFor(() => expect(page().textContent).toContain('Enter your username'));
      expect(page().textContent).toContain('Enter your password');
    });

    it.each([
      [401, 'The username or password is wrong.'],
      [429, 'Too many failed attempts.'],
      [500, 'Something went wrong on the server.'],
    ])('explains the answer %i', async (status, message) => {
      await enter('sam', 'wrong');
      (await request('/auth/login')).flush(null, { status, statusText: 'Refused' });

      await vi.waitFor(() =>
        expect(page().querySelector('[role=alert]')?.textContent).toContain(message),
      );
      expect(page().querySelector<HTMLInputElement>('input[type=password]')?.value).toBe('');
      expect(button('Log in').disabled).toBe(false);
    });

    it('explains that the server cannot be reached', async () => {
      await enter('sam', 'secret');
      (await request('/auth/login')).error(new ProgressEvent('error'));

      await vi.waitFor(() => expect(page().textContent).toContain('The server cannot be reached'));
    });

    it('sends a customer to the customer app', async () => {
      await enter('sam', 'secret');
      (await request('/auth/login')).flush(TOKENS);
      (await request('/auth/me')).flush(profile('CUSTOMER'));
      (await request('/auth/logout')).flush(null);

      await vi.waitFor(() => expect(page().textContent).toContain('Please use the customer app'));
      expect(address()).toBe('/login');
    });
  });
});
