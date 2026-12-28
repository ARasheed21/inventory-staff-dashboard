import { APIRequestContext, expect, Page, WebSocketRoute } from '@playwright/test';

import { change, logIn, nameOf, placeOrder, test } from './support';

async function payForAnOrder(request: APIRequestContext): Promise<string> {
  const id = await placeOrder(request, [
    ['Desk lamp', 2],
    ['Notebook', 1],
  ]);
  await change(request, id, 'payment', 'customer');
  return id;
}

async function packAndShip(page: Page): Promise<void> {
  await page.getByRole('checkbox', { name: 'Desk lamp' }).check();
  await expect(page.getByRole('button', { name: 'Mark as shipped' })).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Notebook' }).check();
  await confirm(page, 'Mark as shipped');
}

async function confirm(page: Page, action: string): Promise<void> {
  await page.getByRole('button', { name: action }).click();
  await page.getByRole('dialog').getByRole('button', { name: action }).click();
}

test('a worker packs a paid order, ships it and delivers it', async ({ page, request }) => {
  const id = await payForAnOrder(request);
  const inQueue = page.getByRole('link', { name: nameOf(id) });
  await page.goto('/');
  await logIn(page, 'warehouse');
  await inQueue.click();
  await expect(page.getByText('Tahrir 1')).toBeVisible();
  await expect(page.getByText('Egypt')).toBeVisible();

  // The packing page has its own address
  await page.reload();
  await packAndShip(page);
  await expect(page.getByText(`${nameOf(id)} is marked as shipped`)).toBeVisible();
  await expect(inQueue).toHaveCount(0);

  await page.getByRole('tab', { name: 'Shipped' }).click();
  await inQueue.click();
  await confirm(page, 'Mark as delivered');
  await expect(page.getByText(`${nameOf(id)} is marked as delivered`)).toBeVisible();
  await expect(inQueue).toHaveCount(0);

  await page.getByRole('tab', { name: 'Delivered' }).click();
  await expect(inQueue).toBeVisible();
});

test('a paid order arrives while the queue is open', async ({ page, request }) => {
  await page.goto('/');
  await logIn(page, 'warehouse');
  await expect(page.getByText('Live', { exact: true })).toBeVisible();
  const id = await payForAnOrder(request);

  const inQueue = page.getByRole('link', { name: nameOf(id) });
  await expect(inQueue).toBeVisible();

  // A colleague ships it from another computer
  await change(request, id, 'ship', 'admin');
  await expect(inQueue).toHaveCount(0);
});

test('a lost connection is shown, and the missed order arrives when it is back', async ({
  page,
  request,
}) => {
  let broken = false;
  const lines: WebSocketRoute[] = [];
  await page.routeWebSocket(/\/api\/ws\//, async (line) => {
    if (broken) {
      await line.close();
    } else {
      line.connectToServer();
      lines.push(line);
    }
  });
  await page.goto('/');
  await logIn(page, 'warehouse');
  await expect(page.getByText('Live', { exact: true })).toBeVisible();

  broken = true;
  await Promise.all(lines.map((line) => line.close()));
  await expect(page.getByText('No live connection')).toBeVisible();
  const id = await payForAnOrder(request);

  broken = false;
  await expect(page.getByText('Live', { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('link', { name: nameOf(id) })).toBeVisible();
});

test('two workers ship the same order, and the second one is told', async ({ page, request }) => {
  // With a live connection, the page often knows before the second worker is done
  await page.routeWebSocket(/\/api\/ws\//, (line) => line.close());
  const id = await payForAnOrder(request);
  await page.goto(`/fulfillment/${id}`);
  await logIn(page, 'warehouse');
  await expect(page.getByRole('heading', { name: nameOf(id) })).toBeVisible();

  await change(request, id, 'ship', 'admin');
  await packAndShip(page);

  await expect(page.getByText(`${nameOf(id)} was changed by someone else`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mark as delivered' })).toBeVisible();
});

test('on a tablet, the order takes the place of the queue', async ({ page, request }) => {
  const id = await payForAnOrder(request);
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/');
  await logIn(page, 'warehouse');
  await page.getByRole('link', { name: nameOf(id) }).click();

  await expect(page.getByRole('heading', { name: nameOf(id) })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Order queue' })).toBeHidden();
  await page.getByRole('link', { name: 'Back to the queue' }).click();
  await expect(page.getByRole('heading', { name: 'Order queue' })).toBeVisible();
  await expect(page).toHaveURL('/fulfillment');
});
