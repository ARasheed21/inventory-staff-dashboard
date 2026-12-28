import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { provideApiConfiguration } from '../../api/api-configuration';
import { ProductImageResponse } from '../../api/models/product-image-response';
import { ProductResponse } from '../../api/models/product-response';
import { Session, SessionStatus } from '../../core/auth/session';
import productsRoutes from './products.routes';

const API = 'http://localhost:8080/api';

function image(id: string): ProductImageResponse {
  return { id, smallUrl: `/images/${id}/small`, largeUrl: `/images/${id}/large` };
}

const LAMP: ProductResponse = {
  id: 'lamp',
  name: 'Desk lamp',
  description: 'Warm light',
  price: '45.50',
  currency: 'USD',
  quantityInStock: 25,
  quantityAvailable: 22,
  category: 'Lighting',
  version: 3,
  images: [],
};

describe('Products', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const status = signal<SessionStatus>('signed-in');

  beforeEach(async () => {
    localStorage.clear();
    status.set('signed-in');
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'products', children: productsRoutes },
            { path: 'elsewhere', children: [] },
          ],
          withComponentInputBinding(),
        ),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(API),
        { provide: Session, useValue: { status } },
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
  const find = (name: string, root: ParentNode = page()) =>
    [...root.querySelectorAll<HTMLElement>('a, button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent!).trim() === name,
    )!;
  const button = (name: string) => find(name) as HTMLButtonElement;
  const dialog = () => document.querySelector('mat-dialog-container');
  const see = (expected: string) => vi.waitFor(() => expect(text()).toContain(expected));
  const seeAnywhere = (expected: string) =>
    vi.waitFor(() => expect(everything()).toContain(expected));
  const request = (url: string, method = 'GET') =>
    vi.waitFor(() => http.expectOne({ url: `${API}${url}`, method }));

  function type(field: HTMLInputElement, value: string): void {
    field.value = value;
    field.dispatchEvent(new Event('input'));
  }

  async function answerDialog(name: string): Promise<void> {
    await vi.waitFor(() => find(name, dialog()!).click());
    await vi.waitFor(() => expect(dialog()).toBeNull());
  }

  describe('list', () => {
    const names = () => [...page().querySelectorAll('tbody a')].map((a) => a.textContent!.trim());
    const answer = (content: ProductResponse[], total = content.length, index = 0) => ({
      content,
      total,
      page: index,
      size: 20,
    });

    async function open(url = '/products', query = 'page=0&size=20', content = [LAMP]) {
      await harness.navigateByUrl(url);
      (await request('/products/categories')).flush(['Lighting', 'Paper']);
      (await request(`/products?${query}`)).flush(answer(content));
      await vi.waitFor(() => expect(names()).toHaveLength(content.length));
    }

    it('shows each product with its cover, price and stock', async () => {
      await harness.navigateByUrl('/products');
      expect(page().querySelector('mat-progress-bar')).toBeTruthy();
      (await request('/products/categories')).flush([]);
      (await request('/products?page=0&size=20')).flush(
        answer([
          { ...LAMP, images: [image('a'), image('b')] },
          { ...LAMP, id: 'pen', name: 'Pen', quantityAvailable: 4, category: undefined },
        ]),
      );

      await vi.waitFor(() => expect(names()).toEqual(['Desk lamp', 'Pen']));
      const [first, second] = [...page().querySelectorAll('tbody tr')];
      expect(first.querySelector('img')!.src).toBe(`${API}/images/a/small`);
      expect(first.textContent).toContain('Lighting');
      expect(first.textContent).toContain('$45.50');
      expect(first.textContent).toContain('22 of 25');
      expect(first.textContent).not.toContain('Low stock');
      expect(second.querySelector('img')).toBeNull();
      expect(second.textContent).toContain('Low stock');
    });

    it('asks the server for the search, and starts at the first page again', async () => {
      await open('/products?page=2', 'page=1&size=20');
      const field = page().querySelector<HTMLInputElement>('input[type=search]')!;
      type(field, 'la');
      type(field, 'lamp ');

      // One request for both, and the space stays where it was typed
      (await request('/products?search=lamp&page=0&size=20')).flush(answer([]));
      await see('No products match');
      expect(address()).toBe('/products?search=lamp');
      expect(field.value).toBe('lamp ');
    });

    it('takes the search and the category from the address', async () => {
      await open('/products?search=desk&category=Old', 'search=desk&category=Old&page=0&size=20');

      expect(page().querySelector<HTMLInputElement>('input[type=search]')!.value).toBe('desk');
      expect(page().querySelector('mat-select')!.textContent).toContain('Old');
      expect(find('Desk lamp').getAttribute('href')).toBe(
        '/products/lamp?search=desk&category=Old',
      );
    });

    it('filters by category', async () => {
      await open();
      page().querySelector<HTMLElement>('mat-select')!.click();
      await vi.waitFor(() => expect(document.querySelectorAll('mat-option')).toHaveLength(3));
      [...document.querySelectorAll<HTMLElement>('mat-option')]
        .find((option) => option.textContent!.includes('Paper'))!
        .click();

      (await request('/products?category=Paper&page=0&size=20')).flush(answer([]));
      await see('No products match');
      expect(address()).toBe('/products?category=Paper');
    });

    it('leads back from a page that has become empty', async () => {
      await open('/products?page=3', 'page=2&size=20', []);
      await see('This page is empty now');
      button('Go to the first page').click();

      (await request('/products?page=0&size=20')).flush(answer([LAMP]));
      await vi.waitFor(() => expect(names()).toHaveLength(1));
    });

    it('says so when there are no products', async () => {
      await open('/products', 'page=0&size=20', []);

      await see('There are no products yet');
    });

    it('explains an error and tries again, also without the categories', async () => {
      await harness.navigateByUrl('/products');
      (await request('/products/categories')).error(new ProgressEvent('error'));
      (await request('/products?page=0&size=20')).error(new ProgressEvent('error'));
      await see('The server cannot be reached');
      button('Try again').click();

      (await request('/products?page=0&size=20')).flush(answer([LAMP]));
      await vi.waitFor(() => expect(names()).toHaveLength(1));
    });
  });

  describe('form', () => {
    const LABELS = ['Name', 'Description', 'Category', 'Price', 'Currency', 'Units on the shelf'];
    type Label = 'Name' | 'Description' | 'Category' | 'Price' | 'Currency' | 'Units on the shelf';
    const fields = () => page().querySelectorAll<HTMLInputElement>('form input, form textarea');
    const field = (label: Label) => fields()[LABELS.indexOf(label)];
    const fill = (label: Label, value: string) => type(field(label), value);
    const save = () => button('Save').click();
    const alert = () => page().querySelector('form [role=alert]')!.textContent!;

    async function openNew(): Promise<void> {
      await harness.navigateByUrl('/products/new');
      (await request('/products/categories')).flush(['Lighting']);
    }

    async function openLamp(product = LAMP): Promise<void> {
      await harness.navigateByUrl(`/products/${product.id}`);
      (await request(`/products/${product.id}`)).flush(product);
      (await request('/products/categories')).flush(['Lighting']);
    }

    it('adds a product and opens its page', async () => {
      await openNew();
      fill('Name', ' Desk lamp ');
      fill('Price', '45.5');
      fill('Currency', 'usd');
      fill('Units on the shelf', '25');
      save();
      const add = await request('/inventory/products', 'POST');
      expect(add.request.body).toEqual({
        name: 'Desk lamp',
        description: '',
        category: '',
        price: '45.5',
        currency: 'USD',
        quantityInStock: 25,
      });
      add.flush({ ...LAMP, version: 0 });

      await vi.waitFor(() => expect(address()).toBe('/products/lamp'));
      (await request('/products/lamp')).flush(LAMP);
      (await request('/products/categories')).flush([]);
      await seeAnywhere('“Desk lamp” is saved');
      await vi.waitFor(() => expect(page().querySelector('h1')!.textContent).toBe('Desk lamp'));
    });

    it('names what is missing and sends nothing', async () => {
      await openNew();
      fill('Units on the shelf', '');
      save();

      await see('Enter a name');
      expect(text()).toContain('Enter a price like 45 or 45.50');
      expect(text()).toContain('Enter a whole number, 0 or more');
    });

    it.each<[Label, string, string]>([
      ['Name', '   ', 'Enter a name'],
      ['Name', 'x'.repeat(256), 'Use at most 255 characters'],
      ['Description', 'x'.repeat(256), 'Use at most 255 characters'],
      ['Price', '4,50', 'Enter a price like'],
      ['Price', '-1', 'Enter a price like'],
      ['Price', '1.555', 'Enter a price like'],
      ['Currency', 'EURO', 'Enter a currency code like USD'],
      ['Units on the shelf', '2.5', 'Enter a whole number'],
      ['Units on the shelf', '2147483648', 'Enter a whole number'],
    ])('refuses the %s "%s"', async (label, value, message) => {
      await openLamp();
      fill(label, value);
      await vi.waitFor(() => expect(button('Save').disabled).toBe(false));
      save();

      await see(message);
    });

    it('shows the product, and saves it only after a change', async () => {
      await openLamp();
      await vi.waitFor(() => expect(field('Name').value).toBe('Desk lamp'));
      expect([...fields()].map((f) => f.value)).toEqual([
        'Desk lamp',
        'Warm light',
        'Lighting',
        '45.50',
        'USD',
        '25',
      ]);
      expect(text()).toContain('3 of them are reserved by unpaid orders');
      expect(button('Save').disabled).toBe(true);

      fill('Name', 'Floor lamp');
      fill('Category', '');
      await vi.waitFor(() => expect(button('Save').disabled).toBe(false));
      save();
      const change = await request('/inventory/products/lamp', 'PUT');
      expect(change.request.body).toMatchObject({ name: 'Floor lamp', category: '', version: 3 });
      expect(page().querySelector('h1')!.textContent).toBe('Desk lamp');
      change.flush({ ...LAMP, name: 'Floor lamp', category: '', price: '45.5', version: 4 });

      await vi.waitFor(() => expect(page().querySelector('h1')!.textContent).toBe('Floor lamp'));
      await vi.waitFor(() => expect(button('Save').disabled).toBe(true));
    });

    it('keeps the edit when a sale came first, and saves on top of it', async () => {
      await openLamp();
      fill('Name', 'Floor lamp');
      await vi.waitFor(() => expect(button('Save').disabled).toBe(false));
      save();
      (await request('/inventory/products/lamp', 'PUT')).flush(null, {
        status: 409,
        statusText: 'Conflict',
      });
      (await request('/products/lamp')).flush({ ...LAMP, quantityInStock: 24, version: 4 });

      await see('Not saved yet');
      expect(field('Name').value).toBe('Floor lamp');
      expect(field('Units on the shelf').value).toBe('24');
      save();
      const again = await request('/inventory/products/lamp', 'PUT');
      expect(again.request.body).toMatchObject({
        name: 'Floor lamp',
        quantityInStock: 24,
        version: 4,
      });
      again.flush({ ...LAMP, name: 'Floor lamp', quantityInStock: 24, version: 5 });
      await vi.waitFor(() => expect(alert().trim()).toBe(''));
    });

    it('names a field that both changed, and keeps the own value', async () => {
      await openLamp();
      fill('Units on the shelf', '50');
      await vi.waitFor(() => expect(button('Save').disabled).toBe(false));
      save();
      (await request('/inventory/products/lamp', 'PUT')).flush(null, {
        status: 409,
        statusText: 'Conflict',
      });
      (await request('/products/lamp')).flush({
        ...LAMP,
        quantityInStock: 24,
        quantityAvailable: 24,
        version: 4,
      });

      await see('Units on the shelf: now “24” on the server, before it was “25”');
      expect(field('Units on the shelf').value).toBe('50');
    });

    it('does not go below what unpaid orders hold, also when an order came in between', async () => {
      await openLamp();
      fill('Units on the shelf', '2');
      await vi.waitFor(() => expect(button('Save').disabled).toBe(false));
      save();
      await see('Unpaid orders hold 3, so keep at least that');

      fill('Units on the shelf', '3');
      await vi.waitFor(() => expect(text()).not.toContain('Unpaid orders hold'));
      save();
      (await request('/inventory/products/lamp', 'PUT')).flush(null, {
        status: 409,
        statusText: 'Conflict',
      });
      (await request('/products/lamp')).flush({ ...LAMP, quantityAvailable: 20, version: 4 });
      await see('Unpaid orders hold 5, so keep at least that');
    });

    it('can be saved again after an answer that did not arrive', async () => {
      await openLamp();
      fill('Name', 'Floor lamp');
      await vi.waitFor(() => expect(button('Save').disabled).toBe(false));
      save();
      (await request('/inventory/products/lamp', 'PUT')).error(new ProgressEvent('error'));
      await see('The server cannot be reached');
      await vi.waitFor(() => expect(button('Save').disabled).toBe(false));

      // The first one had arrived after all
      save();
      (await request('/inventory/products/lamp', 'PUT')).flush(null, {
        status: 409,
        statusText: 'Conflict',
      });
      (await request('/products/lamp')).flush({ ...LAMP, name: 'Floor lamp', version: 4 });
      await see('The product already has these values');
    });

    it('knows its own values in what the server made of them', async () => {
      await openLamp();
      fill('Price', '50');
      fill('Currency', 'eur ');
      await vi.waitFor(() => expect(button('Save').disabled).toBe(false));
      save();
      (await request('/inventory/products/lamp', 'PUT')).flush(null, {
        status: 409,
        statusText: 'Conflict',
      });
      (await request('/products/lamp')).flush({
        ...LAMP,
        price: '50.00',
        currency: 'EUR',
        version: 4,
      });

      await see('The product already has these values');
      expect(text()).not.toContain('on the server, before it was');
      expect(field('Price').value).toBe('50.00');
    });

    it('takes no typing while it saves', async () => {
      await openLamp();
      fill('Name', 'Floor lamp');
      await vi.waitFor(() => expect(button('Save').disabled).toBe(false));
      save();
      const change = await request('/inventory/products/lamp', 'PUT');
      await vi.waitFor(() => expect(field('Description').readOnly).toBe(true));
      change.flush({ ...LAMP, name: 'Floor lamp', version: 4 });
      await vi.waitFor(() => expect(field('Description').readOnly).toBe(false));
    });

    it('warns that a new product may be there already when the answer got lost', async () => {
      await openNew();
      fill('Name', 'Desk lamp');
      fill('Price', '1');
      save();
      (await request('/inventory/products', 'POST')).error(new ProgressEvent('error'));

      await see('Look for it in the list before you save it again');
    });

    it('closes the question when the login ends', async () => {
      await openLamp();
      fill('Name', 'Floor lamp');
      find('Back to the products').click();
      await vi.waitFor(() => expect(dialog()).toBeTruthy());
      status.set('signed-out');

      await vi.waitFor(() => expect(dialog()).toBeNull());
    });

    it('asks before it loses changes', async () => {
      await openLamp();
      fill('Name', 'Floor lamp');
      find('Back to the products').click();
      await answerDialog('Cancel');
      expect(address()).toBe('/products/lamp');
      expect(field('Name').value).toBe('Floor lamp');

      const leaving = TestBed.inject(Router).navigateByUrl('/elsewhere');
      await answerDialog('Leave');
      expect(await leaving).toBe(true);
    });

    it('leaves without a question when nothing is lost or the login has ended', async () => {
      await openLamp();
      expect(await TestBed.inject(Router).navigateByUrl('/elsewhere')).toBe(true);

      await openLamp();
      fill('Name', 'Floor lamp');
      status.set('signed-out');
      expect(await TestBed.inject(Router).navigateByUrl('/elsewhere')).toBe(true);
      expect(dialog()).toBeNull();
    });

    it('does not open the new product after the page was left', async () => {
      await openNew();
      fill('Name', 'Desk lamp');
      fill('Price', '1');
      save();
      const add = await request('/inventory/products', 'POST');
      const leaving = TestBed.inject(Router).navigateByUrl('/elsewhere');
      await answerDialog('Leave');
      await leaving;
      add.flush(LAMP);

      await seeAnywhere('“Desk lamp” is saved');
      expect(address()).toBe('/elsewhere');
    });

    it('explains a product that is not there', async () => {
      await harness.navigateByUrl('/products/nothing');
      (await request('/products/nothing')).flush(null, { status: 404, statusText: 'Not Found' });

      await see('This product does not exist');
      expect(find('Try again')).toBeUndefined();
    });

    it('explains an error and tries again', async () => {
      await harness.navigateByUrl('/products/lamp');
      (await request('/products/lamp')).flush(null, { status: 500, statusText: 'Error' });
      await see('Something went wrong on the server');
      button('Try again').click();

      (await request('/products/lamp')).flush(LAMP);
      (await request('/products/categories')).flush([]);
      await see('Photos');
    });
  });

  describe('photos', () => {
    const IMAGES = '/inventory/products/lamp/images';
    const shown = () =>
      [...page().querySelectorAll<HTMLImageElement>('ol img')].map((img) => img.src.split('/')[5]);
    const alert = () => page().querySelector('app-product-photos [role=alert]')!.textContent!;
    const seeAlert = (expected: string) => vi.waitFor(() => expect(alert()).toContain(expected));
    const isOff = (name: string) => button(name).getAttribute('aria-disabled') === 'true';

    async function open(...ids: string[]): Promise<void> {
      await harness.navigateByUrl('/products/lamp');
      (await request('/products/lamp')).flush({ ...LAMP, images: ids.map(image) });
      (await request('/products/categories')).flush([]);
      await vi.waitFor(() => expect(shown()).toEqual(ids));
    }

    function choose(file: File): void {
      const input = page().querySelector<HTMLInputElement>('input[type=file]')!;
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      // A browser empties `files` with it, which jsdom cannot show on a replaced list
      Object.defineProperty(input, 'value', { value: '', writable: true, configurable: true });
      input.dispatchEvent(new Event('change'));
    }
    const JPEG = new File(['x'], 'lamp.jpg', { type: 'image/jpeg' });

    it('adds a photo as the last one', async () => {
      await open('a');
      choose(JPEG);
      const upload = await request(IMAGES, 'POST');
      expect((upload.request.body as FormData).get('file')).toBeInstanceOf(Blob);
      await vi.waitFor(() => expect(page().querySelector('mat-spinner')).toBeTruthy());
      expect(isOff('Delete photo 1')).toBe(true);
      upload.flush(image('b'));

      await vi.waitFor(() => expect(shown()).toEqual(['a', 'b']));
      expect(page().querySelector('mat-spinner')).toBeNull();
    });

    it('refuses other files and large ones without sending them', async () => {
      await open();
      expect(text()).toContain('No photos yet');
      choose(new File(['x'], 'lamp.gif', { type: 'image/gif' }));
      await seeAlert('Choose a JPEG or PNG file');

      const large = new File(['x'], 'lamp.png', { type: 'image/png' });
      Object.defineProperty(large, 'size', { value: 10 * 1024 * 1024 + 1 });
      choose(large);
      await seeAlert('larger than 10 MB');
    });

    it.each([
      [400, 'This photo cannot be read'],
      [413, 'larger than 10 MB'],
    ])('explains the answer %i to an upload', async (code, message) => {
      await open('a');
      choose(JPEG);
      (await request(IMAGES, 'POST')).flush(null, { status: code, statusText: 'Refused' });

      await seeAlert(message);
      expect(shown()).toEqual(['a']);
    });

    it('allows five, also when somebody else added the fifth', async () => {
      await open('a', 'b', 'c', 'd');
      choose(JPEG);
      (await request(IMAGES, 'POST')).flush(null, { status: 409, statusText: 'Conflict' });
      (await request('/products/lamp')).flush({
        ...LAMP,
        images: ['a', 'b', 'c', 'd', 'e'].map(image),
      });

      await seeAlert('already has 5 photos');
      expect(shown()).toHaveLength(5);
      expect(isOff('Add a photo')).toBe(true);
    });

    it('says so when the server is busy with photos', async () => {
      await open('a');
      choose(JPEG);
      (await request(IMAGES, 'POST')).flush(null, { status: 409, statusText: 'Conflict' });
      (await request('/products/lamp')).flush({ ...LAMP, images: [image('a')] });

      await seeAlert('busy with other photos');
    });

    it('looks what was saved when the answer to an upload got lost', async () => {
      await open('a');
      choose(JPEG);
      (await request(IMAGES, 'POST')).error(new ProgressEvent('error'));
      (await request('/products/lamp')).flush({ ...LAMP, images: [image('a'), image('b')] });
      await seeAlert('These are the photos as they are now');
      expect(shown()).toEqual(['a', 'b']);

      choose(JPEG);
      (await request(IMAGES, 'POST')).error(new ProgressEvent('error'));
      (await request('/products/lamp')).error(new ProgressEvent('error'));
      await seeAlert('Reload this page before you try again');
    });

    it('asks before the page is left during an upload', async () => {
      await open();
      choose(JPEG);
      const upload = await request(IMAGES, 'POST');
      const closing = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(closing);
      expect(closing.defaultPrevented).toBe(true);
      find('Back to the products').click();
      await seeAnywhere('A photo is still being uploaded');
      await answerDialog('Cancel');
      upload.flush(image('a'));

      await vi.waitFor(() => expect(shown()).toEqual(['a']));
      expect(await TestBed.inject(Router).navigateByUrl('/elsewhere')).toBe(true);
    });

    it('changes the order', async () => {
      await open('a', 'b', 'c');
      expect(isOff('Move photo 1 forward')).toBe(true);
      expect(isOff('Move photo 3 back')).toBe(true);
      button('Move photo 2 forward').click();
      const order = await request(`${IMAGES}/order`, 'PUT');
      expect(order.request.body).toEqual({ imageIds: ['b', 'a', 'c'] });
      expect(shown()).toEqual(['a', 'b', 'c']);
      order.flush(['b', 'a', 'c'].map(image));

      await vi.waitFor(() => expect(shown()).toEqual(['b', 'a', 'c']));
    });

    it('deletes after a confirmation', async () => {
      await open('a', 'b');
      button('Delete photo 1').click();
      await answerDialog('Cancel');
      button('Delete photo 1').click();
      await answerDialog('Delete');
      (await request(`${IMAGES}/a`, 'DELETE')).flush(null);

      await vi.waitFor(() => expect(shown()).toEqual(['b']));
    });

    it('shows the photos as they are after somebody else changed them', async () => {
      await open('a', 'b');
      button('Move photo 1 back').click();
      (await request(`${IMAGES}/order`, 'PUT')).flush(null, {
        status: 409,
        statusText: 'Conflict',
      });
      (await request('/products/lamp')).flush({ ...LAMP, images: [image('b')] });

      await seeAlert('changed by someone else');
      expect(shown()).toEqual(['b']);
    });

    it('keeps new photos and the edit of the form apart', async () => {
      await open('a');
      const name = page().querySelector<HTMLInputElement>('form input')!;
      type(name, 'Floor lamp');
      choose(JPEG);
      (await request(IMAGES, 'POST')).flush(image('b'));
      await vi.waitFor(() => expect(shown()).toEqual(['a', 'b']));
      expect(name.value).toBe('Floor lamp');
      button('Save').click();

      // Read by the server before the photo arrived
      (await request('/inventory/products/lamp', 'PUT')).flush({
        ...LAMP,
        name: 'Floor lamp',
        version: 4,
        images: [image('a')],
      });
      await vi.waitFor(() => expect(page().querySelector('h1')!.textContent).toBe('Floor lamp'));
      expect(shown()).toEqual(['a', 'b']);
    });
  });
});
