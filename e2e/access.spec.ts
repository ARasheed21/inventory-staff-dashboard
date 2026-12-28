import { expect, Page, test } from '@playwright/test';

const API = 'http://localhost:8080/api';

async function logIn(page: Page, account: string, password = account): Promise<void> {
  await page.getByLabel('Username').fill(account);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

const heading = (page: Page, name: string) =>
  expect(page.getByRole('heading', { name })).toBeVisible();
const menu = (page: Page) => page.getByRole('navigation', { name: 'Main' }).getByRole('link');

// The Content Security Policy blocks without a visible error, so every journey watches for it
let blocked: string[];
test.beforeEach(({ page }) => {
  blocked = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) {
      blocked.push(message.text());
    }
  });
});
test.afterEach(() => expect(blocked).toEqual([]));

test('a warehouse worker logs in, stays logged in and logs out', async ({ page }) => {
  await page.goto('/');
  await logIn(page, 'warehouse');
  await heading(page, 'Order queue');
  await expect(menu(page)).toHaveText(['Order queue', 'Stock']);

  await page.reload();
  await heading(page, 'Order queue');

  await page.goto('/products');
  await heading(page, 'No access');
  await expect(page).toHaveURL('/products');

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL('/login');
  await page.reload();
  await expect(page.getByLabel('Username')).toBeVisible();
});

test('an admin gets the page they wanted, and every menu entry', async ({ page }) => {
  await page.goto('/products');
  await logIn(page, 'admin');
  await heading(page, 'Products');
  await expect(menu(page)).toHaveText(['Order queue', 'Stock', 'Products', 'All orders']);
});

test('a customer is sent to the customer app', async ({ page }) => {
  await page.goto('/');
  await logIn(page, 'customer');
  await expect(page.getByRole('alert')).toContainText('Please use the customer app');
});

test('a wrong password is explained', async ({ page }) => {
  await page.goto('/');
  await logIn(page, 'warehouse', 'wrong');
  await expect(page.getByRole('alert')).toContainText('wrong');
});

test('two tabs renew the login together and log out together', async ({ page, context }) => {
  await page.goto('/');
  await logIn(page, 'warehouse');
  await heading(page, 'Order queue');

  // Opened together, several times: every start uses up a refresh token
  const second = await context.newPage();
  for (let i = 0; i < 3; i++) {
    await Promise.all([page.reload(), second.goto('/stock')]);
    await heading(page, 'Order queue');
    await heading(second, 'Stock');
  }

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(second).toHaveURL(/\/login/);
});

test('a login that the server ended leads to the login page', async ({ page, request }) => {
  await page.goto('/stock');
  await logIn(page, 'warehouse');
  await heading(page, 'Stock');

  const stored = await page.evaluate(() => localStorage.getItem('inventory-staff.login'));
  const { refreshToken } = JSON.parse(stored!) as { refreshToken: string };
  await request.post(`${API}/auth/logout`, { data: { refreshToken } });
  await page.reload();

  await expect(page.getByRole('alert')).toContainText('Your login has ended');
  await logIn(page, 'warehouse');
  await heading(page, 'Stock');
});
