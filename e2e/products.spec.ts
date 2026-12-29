import { APIRequestContext, expect, Page } from '@playwright/test';

import { API, heading, logIn, test, tokenOf } from './support';

/** The smallest useful picture: one red pixel. */
const PHOTO = {
  name: 'lamp.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
    'base64',
  ),
};

async function addProduct(request: APIRequestContext, name: string, units: number) {
  const answer = await request.post(`${API}/inventory/products`, {
    headers: await tokenOf(request, 'admin'),
    data: { name, price: '10.00', currency: 'USD', quantityInStock: units },
  });
  expect(answer.ok(), await answer.text()).toBe(true);
  return ((await answer.json()) as { id: string }).id;
}

/** Reserves the units. The order is not paid. */
async function order(request: APIRequestContext, productId: string, quantity: number) {
  const answer = await request.post(`${API}/orders`, {
    headers: await tokenOf(request, 'customer'),
    data: {
      customerId: 'customer',
      items: [{ productId, quantity }],
      shippingAddress: {
        street: 'Tahrir 1',
        city: 'Cairo',
        country: 'EG',
        recipientName: 'Mona Ali',
        phone: '+201001234567',
      },
    },
  });
  expect(answer.ok(), await answer.text()).toBe(true);
}

/** Other runs may have left products behind, so every name is used once. */
const unique = (name: string) => `${name} ${Date.now()}`;

const photos = (page: Page) => page.getByRole('img', { name: /^Photo/ });

async function expectLoaded(page: Page, position: number): Promise<void> {
  await expect
    .poll(() =>
      photos(page)
        .nth(position)
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
}

test('an admin adds a product with photos and finds it again', async ({ page }) => {
  const name = unique('Floor lamp');
  await page.goto('/products');
  await logIn(page, 'admin');
  await page.getByRole('link', { name: 'Add a product' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Enter a name')).toBeVisible();

  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Price').fill('45.5');
  await page.getByLabel('Category').fill('Lighting');
  await page.getByLabel('Units on the shelf').fill('4');
  await page.getByRole('button', { name: 'Save' }).click();
  await heading(page, name);
  await expect(page).toHaveURL(/\/products\/[0-9a-f-]{36}$/);

  for (const count of [1, 2]) {
    await page.getByLabel('Photo file').setInputFiles(PHOTO);
    await expect(photos(page)).toHaveCount(count);
    await expectLoaded(page, count - 1);
  }
  const second = await photos(page).nth(1).getAttribute('src');
  await page.getByRole('button', { name: 'Move photo 2 forward' }).click();
  await expect(photos(page).first()).toHaveAttribute('src', second!);
  await page.getByRole('button', { name: 'Delete photo 2' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(photos(page)).toHaveCount(1);

  await page.getByRole('link', { name: 'Back to the products' }).click();
  await page.getByLabel('Search in name and description').fill(name);
  const row = page.getByRole('row', { name });
  await expect(row).toContainText('$45.50');
  await expect(row).toContainText('Low stock');
  await expect(row.locator('img')).toHaveAttribute('src', second!);
});

test('a customer orders while an admin edits, and nothing is lost', async ({ page, request }) => {
  const name = unique('Notebook');
  const id = await addProduct(request, name, 20);
  await page.goto(`/products/${id}`);
  await logIn(page, 'admin');
  await page.getByLabel('Description').fill('Lined, A5');
  await order(request, id, 3);
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByText('Not saved yet')).toBeVisible();
  await expect(page.getByText('3 of them are reserved')).toBeVisible();
  await expect(page.getByLabel('Description')).toHaveValue('Lined, A5');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(`“${name}” is saved`)).toBeVisible();

  await page.getByLabel('Units on the shelf').fill('2');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Unpaid orders hold 3')).toBeVisible();

  // The question also comes at a logout
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByLabel('Units on the shelf')).toHaveValue('2');
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL('/login');
});

test('the back button still works after somebody decided to stay', async ({ page, request }) => {
  const name = unique('Ruler');
  await addProduct(request, name, 20);
  await page.goto(`/products?search=${encodeURIComponent(name)}`);
  await logIn(page, 'admin');
  await page.getByRole('link', { name }).click();
  await page.getByLabel('Description').fill('30 cm');
  const product = page.url();

  await page.goBack();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(product);
  await expect(page.getByLabel('Description')).toHaveValue('30 cm');
  await page.goBack();
  await page.getByRole('dialog').getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(/\/products\?search=Ruler/);
  await heading(page, 'Products');
});

test('a warehouse worker sees what is reserved, free and low', async ({ page, request }) => {
  const name = unique('Stapler');
  const id = await addProduct(request, name, 14);
  await order(request, id, 3);
  await page.goto('/stock');
  await logIn(page, 'warehouse');
  await page.getByLabel('Search by name').fill(name);

  const row = page.getByRole('row', { name });
  await expect(row.getByRole('cell')).toHaveText([name, '14', '3', '11', '']);
  await page.getByLabel('Low stock limit').fill('11');
  await page.getByLabel('Only low stock').check();
  await expect(row).toContainText('Low stock');

  // The search is in the address, and the limit in the browser
  await page.reload();
  await expect(row).toContainText('Low stock');
  await expect(page.getByRole('link', { name })).toHaveCount(0);
});
