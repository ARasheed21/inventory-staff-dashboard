import { APIRequestContext, expect, Page, test as base } from '@playwright/test';

export const API = 'http://localhost:8080/api';

/** The Content Security Policy blocks without a visible error, so every journey watches for it. */
export const test = base.extend<{ nothingBlocked: undefined }>({
  nothingBlocked: [
    async ({ context }, use) => {
      const blocked: string[] = [];
      context.on('console', (message) => {
        if (message.text().includes('Content Security Policy')) {
          blocked.push(message.text());
        }
      });
      await use(undefined);
      expect(blocked).toEqual([]);
    },
    { auto: true },
  ],
});

/** For what somebody else does meanwhile, straight at the server. */
export async function tokenOf(request: APIRequestContext, account: string) {
  const answer = await request.post(`${API}/auth/login`, {
    data: { username: account, password: account },
  });
  const { accessToken } = (await answer.json()) as { accessToken: string };
  return { Authorization: `Bearer ${accessToken}` };
}

export async function logIn(page: Page, account: string, password = account): Promise<void> {
  await page.getByLabel('Username').fill(account);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

export const heading = (page: Page, name: string) =>
  expect(page.getByRole('heading', { name })).toBeVisible();

/** An admin adds these products, and a customer orders them. Answers with the id of the order. */
export async function placeOrder(
  request: APIRequestContext,
  products: readonly (readonly [name: string, quantity: number])[],
): Promise<string> {
  const admin = await tokenOf(request, 'admin');
  const items = [];
  for (const [name, quantity] of products) {
    const product = await request.post(`${API}/inventory/products`, {
      headers: admin,
      data: { name, price: '10.00', currency: 'USD', quantityInStock: 10 },
    });
    expect(product.ok(), await product.text()).toBe(true);
    const { id } = (await product.json()) as { id: string };
    items.push({ productId: id, quantity });
  }
  const placed = await request.post(`${API}/orders`, {
    headers: await tokenOf(request, 'customer'),
    data: {
      customerId: 'customer',
      items,
      shippingAddress: {
        street: 'Tahrir 1',
        city: 'Cairo',
        country: 'EG',
        recipientName: 'Mona Ali',
        phone: '+201001234567',
      },
    },
  });
  expect(placed.ok(), await placed.text()).toBe(true);
  return ((await placed.json()) as { id: string }).id;
}

export async function change(
  request: APIRequestContext,
  orderId: string,
  action: 'payment' | 'ship' | 'deliver' | 'cancel',
  account: string,
): Promise<void> {
  const answer = await request.post(`${API}/orders/${orderId}/${action}`, {
    headers: await tokenOf(request, account),
  });
  expect(answer.ok(), await answer.text()).toBe(true);
}

export const nameOf = (orderId: string) => `Order ${orderId.slice(0, 8)}`;
